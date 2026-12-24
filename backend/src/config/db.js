import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

const IS_VERCEL =
  process.env.VERCEL === "1" ||
  process.env.VERCEL === "true" ||
  process.env.AWS_LAMBDA_FUNCTION_NAME;
const DATA_DIR = IS_VERCEL
  ? path.join("/tmp", "data")
  : path.resolve(process.cwd(), "data");
const IS_TEST =
  process.env.NODE_ENV === "test" ||
  process.execArgv.includes("--test") ||
  Boolean(process.env.NODE_TEST_CONTEXT);
const DB_FILE = path.join(
  DATA_DIR,
  IS_TEST ? `attendance-db.test.${process.pid}.json` : "attendance-db.json",
);

try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (err) {
  console.warn("[Database] Could not create data directory:", err.message);
}

class Database {
  constructor() {
    this._dirtyCollections = new Set();
    this._dirtyUserIds = new Set();
    this._deletedUserIds = new Set();
    this._fullUsersSync = false;
    this._mongoHasUsers = false;
    this._dirtySessionIds = new Set();
    this._deletedSessionIds = new Set();
    this._fullSessionsSync = false;
    this._mongoHasSessions = false;
    this._dirtyRecordKeys = new Set();
    this._deletedRecordSessionIds = new Set();
    this._fullRecordsSync = false;
    this._mongoHasRecords = false;
    this._lastHydratedAt = 0;
    this._hydrateStartedAt = 0;
    this._hydratePromise = null;
    this._lastSyncError = null;
    this._collectionMutationVersion = {};
    this.data = this.load();
  }

  cleanAndDeduplicate(data) {
    if (!data || typeof data !== "object") return this.getInitialData();
    const clean = (arr, keyFn = (i) => i?.id) => {
      if (!Array.isArray(arr)) return [];
      const seen = new Set();
      const res = [];
      for (const item of arr) {
        if (!item) continue;
        const key = keyFn(item);
        if (key) {
          if (!seen.has(key)) {
            seen.add(key);
            res.push(item);
          }
        } else {
          res.push(item);
        }
      }
      return res;
    };

    data.users = clean(data.users).map((u) => {
      let status = u.accountStatus;
      if (status === "INVITED") status = "PENDING_ACTIVATION";
      if (!status) {
        if (u.isActive === false) {
          status = "DEACTIVATED";
        } else if (u.role === "STUDENT") {
          status = u.passwordHash ? "ACTIVE" : "PENDING_ACTIVATION";
        } else {
          status = "ACTIVE";
        }
      }

      let dob = u.dateOfBirth;
      if (!dob && u.role === "STUDENT") {
        if (u.studentId === "STU-1001") dob = "2004-05-15";
        else if (u.studentId === "STU-1002") dob = "2003-08-20";
        else if (u.studentId === "STU-1003") dob = "2004-01-10";
        else if (u.studentId === "STU-1004") dob = "2003-11-25";
        else if (u.studentId === "STU-1005") dob = "2004-09-02";
      }

      return {
        ...u,
        nameEnglish: u.nameEnglish || u.name || "Student",
        accountStatus: status,
        major:
          u.role === "STUDENT"
            ? "Software Development"
            : u.major || "Computer Science",
        department:
          u.role === "STUDENT"
            ? "Computer Studies"
            : u.department || "Computer Science & Engineering",
        classGroup: u.role === "STUDENT" ? "ES3" : u.classGroup || "",
        year: u.role === "STUDENT" ? 4 : u.year || 3,
        dateOfBirth: dob || null,
        profilePicture: u.profilePicture || null,
        failedActivationAttempts:
          typeof u.failedActivationAttempts === "number"
            ? u.failedActivationAttempts
            : 0,
        activationLockedUntil: u.activationLockedUntil || null,
        mustChangePassword: Boolean(u.mustChangePassword),
        tokenVersion: typeof u.tokenVersion === "number" ? u.tokenVersion : 1,
      };
    });
    data.semesters = clean(data.semesters);
    data.subjects = clean(data.subjects);
    data.sessions = clean(data.sessions);
    data.enrollments = clean(
      data.enrollments,
      (e) => e?.id || `${e?.studentId}_${e?.subjectId}`,
    );
    data.attendanceRecords = clean(
      data.attendanceRecords,
      (r) => r?.id || `${r?.sessionId}_${r?.studentId}`,
    );
    data.auditLogs = clean(data.auditLogs);
    data.leaveRequests = clean(data.leaveRequests);
    data.announcements = clean(data.announcements);
    data.holidays = clean(data.holidays);
    return data;
  }

  load() {
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, "utf-8");
        return this.cleanAndDeduplicate(JSON.parse(raw));
      } catch (err) {
        console.error("Error reading database file, loading defaults:", err);
      }
    }
    return this.getInitialData();
  }

  save(dirtyCollections = null, options = {}) {
    const allCollections = [
      "users",
      "semesters",
      "subjects",
      "enrollments",
      "sessions",
      "attendanceRecords",
      "auditLogs",
      "leaveRequests",
      "announcements",
      "holidays",
      "otps",
    ];
    if (!dirtyCollections) {
      this.cleanAndDeduplicate(this.data);
      for (const c of allCollections) this._dirtyCollections.add(c);
      this._fullUsersSync = true;
      this._fullSessionsSync = true;
      this._fullRecordsSync = true;
    } else {
      const targets = Array.isArray(dirtyCollections)
        ? dirtyCollections
        : [dirtyCollections];
      if (targets.includes("users")) {
        this.cleanAndDeduplicate({ ...this.data, users: this.data.users });
        if (!options.userMutationOnly) {
          this._fullUsersSync = true;
        }
      }
      if (targets.includes("sessions") && !options.sessionMutationOnly) {
        this._fullSessionsSync = true;
      }
      if (
        targets.includes("attendanceRecords") &&
        !options.recordMutationOnly
      ) {
        this._fullRecordsSync = true;
      }
      for (const c of targets) this._dirtyCollections.add(c);
    }

    const touchedCollections = dirtyCollections
      ? Array.isArray(dirtyCollections)
        ? dirtyCollections
        : [dirtyCollections]
      : allCollections;
    for (const c of touchedCollections) {
      this._collectionMutationVersion[c] =
        (this._collectionMutationVersion[c] || 0) + 1;
    }

    if (IS_TEST) {
      this._lastHydratedAt = Date.now();
    }

    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), "utf-8");
    } catch (err) {
      console.warn("Failed to write database file:", err.message);
    }

    // Persist to MongoDB Atlas if connected (coalesced + serialized to avoid delete/insert races)
    if (
      !IS_TEST &&
      mongoose.connection &&
      mongoose.connection.readyState === 1
    ) {
      if (!this._syncScheduled) {
        this._syncScheduled = true;
        this._mongoSyncChain = (this._mongoSyncChain || Promise.resolve()).then(
          async () => {
            this._syncScheduled = false;
            try {
              await this.syncAllToMongo();
              this._lastSyncError = null;
            } catch (err) {
              this._lastSyncError = err;
              console.warn(
                "[MongoDB Atlas Sync] Background sync warning:",
                err.message,
              );
            }
          },
        );
      }
    }
  }

  async flush(options = {}) {
    while (this._mongoSyncChain) {
      const pending = this._mongoSyncChain;
      await pending;
      if (pending === this._mongoSyncChain) {
        break;
      }
    }
    if (options.throwOnError && this._lastSyncError) {
      const err = this._lastSyncError;
      this._lastSyncError = null;
      throw err;
    }
  }

  async ensureFreshFromMongo(force = false) {
    if (IS_TEST) return;
    if (
      !mongoose.connection ||
      mongoose.connection.readyState !== 1 ||
      !mongoose.connection.db
    )
      return;

    await this.flush();

    const FRESHNESS_TTL_MS = 1500;
    if (
      !force &&
      this._lastHydratedAt &&
      Date.now() - this._lastHydratedAt < FRESHNESS_TTL_MS
    ) {
      return;
    }

    const requestStartedAt = Date.now();
    if (this._hydratePromise) {
      const startedBeforeRequest = this._hydrateStartedAt <= requestStartedAt;
      await this._hydratePromise;
      // If a forced read arrived after an older hydration began, re-read once so
      // writes committed right before this request (e.g., activation or session creation) are visible.
      if (!force || !startedBeforeRequest) {
        return;
      }
      await this.flush();
    }

    if (!this._hydratePromise) {
      this._hydrateStartedAt = Date.now();
      this._hydratePromise = this.hydrateFromMongo().finally(() => {
        this._hydratePromise = null;
      });
    }
    await this._hydratePromise;
  }

  /**
   * Targeted single-user refresh from MongoDB Atlas.
   * Ensures accountStatus and tokenVersion are never stale across serverless instances
   * (e.g., immediately after account activation, password reset, or reactivation).
   */
  async refreshUserFromMongo(userId) {
    if (IS_TEST || !userId) return null;
    if (
      !mongoose.connection ||
      mongoose.connection.readyState !== 1 ||
      !mongoose.connection.db
    ) {
      return this.findUserById(userId) || null;
    }
    try {
      if (this._mongoSyncChain) {
        await this._mongoSyncChain;
      }
      // Do not overwrite an uncommitted local change for the same user
      if (this._dirtyUserIds && this._dirtyUserIds.has(userId)) {
        return this.findUserById(userId) || null;
      }
      const doc = await mongoose.connection.db
        .collection("users")
        .findOne({ id: userId });
      if (!doc) return null;
      const { _id, ...cleanDoc } = doc;
      if (!Array.isArray(this.data.users)) this.data.users = [];
      const idx = this.data.users.findIndex((u) => u.id === userId);
      if (idx !== -1) {
        this.data.users[idx] = cleanDoc;
      } else {
        this.data.users.push(cleanDoc);
      }
      return cleanDoc;
    } catch (err) {
      console.warn("[MongoDB Atlas] Single-user refresh warning:", err.message);
      return this.findUserById(userId) || null;
    }
  }

  /**
   * Targeted single-session refresh from MongoDB Atlas.
   * Prevents false 404s across serverless instances immediately after session creation.
   */
  async refreshSessionFromMongo(sessionId) {
    if (IS_TEST || !sessionId) return null;
    if (
      !mongoose.connection ||
      mongoose.connection.readyState !== 1 ||
      !mongoose.connection.db
    ) {
      return this.findSessionById(sessionId) || null;
    }
    try {
      await this.flush();
      if (this._dirtySessionIds && this._dirtySessionIds.has(sessionId)) {
        return this.findSessionById(sessionId) || null;
      }
      if (this._deletedSessionIds && this._deletedSessionIds.has(sessionId)) {
        return null;
      }
      const doc = await mongoose.connection.db
        .collection("sessions")
        .findOne({ id: sessionId });
      if (!doc) return null;
      const { _id, ...cleanDoc } = doc;
      if (!Array.isArray(this.data.sessions)) this.data.sessions = [];
      const idx = this.data.sessions.findIndex((s) => s.id === sessionId);
      if (idx !== -1) {
        this.data.sessions[idx] = cleanDoc;
      } else {
        this.data.sessions.unshift(cleanDoc);
      }
      this._mongoHasSessions = true;
      return cleanDoc;
    } catch (err) {
      console.warn(
        "[MongoDB Atlas] Single-session refresh warning:",
        err.message,
      );
      return this.findSessionById(sessionId) || null;
    }
  }

  /**
   * Guaranteed awaited atomic upsert of newly created/updated sessions to MongoDB Atlas.
   * Throws when MongoDB is connected and the write fails so callers never return a phantom 201.
   */
  async upsertSessionsToMongo(sessions) {
    if (IS_TEST || !Array.isArray(sessions) || sessions.length === 0) return;
    if (
      !mongoose.connection ||
      mongoose.connection.readyState !== 1 ||
      !mongoose.connection.db
    ) {
      return;
    }
    const ops = sessions
      .filter((s) => s && s.id)
      .map((s) => {
        const { _id, ...cleanSess } = s;
        return {
          replaceOne: {
            filter: { id: cleanSess.id },
            replacement: cleanSess,
            upsert: true,
          },
        };
      });
    if (ops.length === 0) return;
    await this.flush();
    await mongoose.connection.db
      .collection("sessions")
      .bulkWrite(ops, { ordered: false });
    this._mongoHasSessions = true;
    for (const s of sessions) {
      if (s && s.id) {
        this._dirtySessionIds.delete(s.id);
      }
    }
    if (
      this._dirtySessionIds.size === 0 &&
      this._deletedSessionIds.size === 0 &&
      !this._fullSessionsSync
    ) {
      this._dirtyCollections.delete("sessions");
    }
  }

  async syncAllToMongo() {
    if (IS_TEST) return;
    if (
      !mongoose.connection ||
      mongoose.connection.readyState !== 1 ||
      !mongoose.connection.db
    )
      return;
    const collections =
      this._dirtyCollections && this._dirtyCollections.size > 0
        ? Array.from(this._dirtyCollections)
        : [
            "users",
            "semesters",
            "subjects",
            "enrollments",
            "sessions",
            "attendanceRecords",
            "auditLogs",
            "leaveRequests",
            "announcements",
            "holidays",
            "otps",
          ];
    this._dirtyCollections.clear();

    const dirtyUserIds = Array.from(this._dirtyUserIds);
    const deletedUserIds = Array.from(this._deletedUserIds);
    const fullUsersSync = this._fullUsersSync;
    this._dirtyUserIds.clear();
    this._deletedUserIds.clear();
    this._fullUsersSync = false;

    const dirtySessionIds = Array.from(this._dirtySessionIds);
    const deletedSessionIds = Array.from(this._deletedSessionIds);
    const fullSessionsSync = this._fullSessionsSync;
    this._dirtySessionIds.clear();
    this._deletedSessionIds.clear();
    this._fullSessionsSync = false;

    const dirtyRecordKeys = Array.from(this._dirtyRecordKeys);
    const deletedRecordSessionIds = Array.from(this._deletedRecordSessionIds);
    const fullRecordsSync = this._fullRecordsSync;
    this._dirtyRecordKeys.clear();
    this._deletedRecordSessionIds.clear();
    this._fullRecordsSync = false;

    const db = mongoose.connection.db;
    try {
      await Promise.all(
        collections.map(async (collName) => {
          const rawItems = this.data[collName] || [];
          const coll = db.collection(collName);

          // Atomic per-user upserts/deletes prevent concurrent serverless instances from overwriting each other's activations
          if (
            collName === "users" &&
            !fullUsersSync &&
            (dirtyUserIds.length > 0 || deletedUserIds.length > 0)
          ) {
            const ops = [];
            for (const uid of dirtyUserIds) {
              const userObj = rawItems.find((u) => u.id === uid);
              if (userObj) {
                const { _id, ...cleanUser } = userObj;
                ops.push({
                  replaceOne: {
                    filter: { id: uid },
                    replacement: cleanUser,
                    upsert: true,
                  },
                });
              }
            }
            for (const uid of deletedUserIds) {
              ops.push({
                deleteOne: {
                  filter: { id: uid },
                },
              });
            }
            if (ops.length > 0) {
              await coll.bulkWrite(ops, { ordered: false });
              if (dirtyUserIds.length > 0) this._mongoHasUsers = true;
            }
            return;
          }

          // Atomic per-session upserts/deletes (never fall through to deleteMany on concurrent serverless instances)
          if (
            collName === "sessions" &&
            !fullSessionsSync &&
            (dirtySessionIds.length > 0 || deletedSessionIds.length > 0)
          ) {
            const ops = [];
            for (const sid of dirtySessionIds) {
              const sessObj = rawItems.find((s) => s.id === sid);
              if (sessObj) {
                const { _id, ...cleanSess } = sessObj;
                ops.push({
                  replaceOne: {
                    filter: { id: sid },
                    replacement: cleanSess,
                    upsert: true,
                  },
                });
              }
            }
            for (const sid of deletedSessionIds) {
              ops.push({
                deleteOne: {
                  filter: { id: sid },
                },
              });
            }
            if (ops.length > 0) {
              await coll.bulkWrite(ops, { ordered: false });
              if (dirtySessionIds.length > 0) this._mongoHasSessions = true;
            }
            return;
          }

          // Atomic per-attendanceRecord upserts/deletes so simultaneous QR check-ins never overwrite each other
          if (
            collName === "attendanceRecords" &&
            !fullRecordsSync &&
            (dirtyRecordKeys.length > 0 || deletedRecordSessionIds.length > 0)
          ) {
            const ops = [];
            for (const key of dirtyRecordKeys) {
              const [sid, stuId] = key.split("::");
              const recObj = rawItems.find(
                (r) => r.sessionId === sid && r.studentId === stuId,
              );
              if (recObj) {
                const { _id, ...cleanRec } = recObj;
                ops.push({
                  replaceOne: {
                    filter: { sessionId: sid, studentId: stuId },
                    replacement: cleanRec,
                    upsert: true,
                  },
                });
              }
            }
            for (const sid of deletedRecordSessionIds) {
              ops.push({
                deleteMany: {
                  filter: { sessionId: sid },
                },
              });
            }
            if (ops.length > 0) {
              await coll.bulkWrite(ops, { ordered: false });
              if (dirtyRecordKeys.length > 0) this._mongoHasRecords = true;
            }
            return;
          }

          await coll.deleteMany({});
          if (rawItems.length > 0) {
            const cleanItems = rawItems.map(({ _id, ...rest }) => rest);
            await coll.insertMany(cleanItems);
          }
          if (collName === "users") {
            this._mongoHasUsers = rawItems.length > 0;
          } else if (collName === "sessions") {
            this._mongoHasSessions = rawItems.length > 0;
          } else if (collName === "attendanceRecords") {
            this._mongoHasRecords = rawItems.length > 0;
          }
        }),
      );
    } catch (err) {
      for (const c of collections) this._dirtyCollections.add(c);
      for (const uid of dirtyUserIds) this._dirtyUserIds.add(uid);
      for (const uid of deletedUserIds) this._deletedUserIds.add(uid);
      if (fullUsersSync) this._fullUsersSync = true;
      for (const sid of dirtySessionIds) this._dirtySessionIds.add(sid);
      for (const sid of deletedSessionIds) this._deletedSessionIds.add(sid);
      if (fullSessionsSync) this._fullSessionsSync = true;
      for (const k of dirtyRecordKeys) this._dirtyRecordKeys.add(k);
      for (const sid of deletedRecordSessionIds)
        this._deletedRecordSessionIds.add(sid);
      if (fullRecordsSync) this._fullRecordsSync = true;
      throw err;
    }
  }

  async hydrateFromMongo() {
    try {
      if (IS_TEST) return;
      if (
        !mongoose.connection ||
        mongoose.connection.readyState !== 1 ||
        !mongoose.connection.db
      )
        return;
      const db = mongoose.connection.db;
      const collections = [
        "users",
        "semesters",
        "subjects",
        "enrollments",
        "sessions",
        "attendanceRecords",
        "auditLogs",
        "leaveRequests",
        "announcements",
        "holidays",
        "otps",
      ];
      const wasHydrated = this._lastHydratedAt > 0;
      const startVersions = {};
      for (const collName of collections) {
        startVersions[collName] =
          this._collectionMutationVersion[collName] || 0;
      }
      const results = await Promise.all(
        collections.map(async (collName) => {
          const docs = await db.collection(collName).find({}).toArray();
          return { collName, docs };
        }),
      );

      const usersResult = results.find((r) => r.collName === "users");
      const mongoHasUsers = Boolean(usersResult && usersResult.docs.length > 0);
      this._mongoHasUsers = mongoHasUsers;
      const sessionsResult = results.find((r) => r.collName === "sessions");
      this._mongoHasSessions = Boolean(
        sessionsResult && sessionsResult.docs.length > 0,
      );
      const recordsResult = results.find(
        (r) => r.collName === "attendanceRecords",
      );
      this._mongoHasRecords = Boolean(
        recordsResult && recordsResult.docs.length > 0,
      );

      let skippedModifiedCollection = false;
      const hasData = results.some((r) => r.docs.length > 0);
      if (hasData) {
        for (const { collName, docs } of results) {
          // Do not overwrite a collection that received local writes or has uncommitted changes
          const hasDirtyChanges =
            this._dirtyCollections.has(collName) ||
            (collName === "users" &&
              (this._dirtyUserIds.size > 0 ||
                this._deletedUserIds.size > 0 ||
                this._fullUsersSync)) ||
            (collName === "sessions" &&
              (this._dirtySessionIds.size > 0 ||
                this._deletedSessionIds.size > 0 ||
                this._fullSessionsSync)) ||
            (collName === "attendanceRecords" &&
              (this._dirtyRecordKeys.size > 0 ||
                this._deletedRecordSessionIds.size > 0 ||
                this._fullRecordsSync));
          if (
            hasDirtyChanges ||
            (this._collectionMutationVersion[collName] || 0) !==
              startVersions[collName]
          ) {
            skippedModifiedCollection = true;
            continue;
          }
          if (mongoHasUsers || docs.length > 0) {
            this.data[collName] = docs.map(({ _id, ...rest }) => rest);
          }
        }
        this.cleanAndDeduplicate(this.data);
        if (!skippedModifiedCollection) {
          this._lastHydratedAt = Date.now();
        }
        try {
          fs.writeFileSync(
            DB_FILE,
            JSON.stringify(this.data, null, 2),
            "utf-8",
          );
        } catch (_) {}
        if (!wasHydrated) {
          console.log(
            "[MongoDB Atlas] Hydrated state from MongoDB Atlas cluster.",
          );
        }
      } else if (!skippedModifiedCollection) {
        this._lastHydratedAt = Date.now();
      }
    } catch (err) {
      console.warn("[MongoDB Atlas] Hydration warning:", err.message);
    }
  }

  getInitialData() {
    return {
      users: [
        {
          id: "usr-cm-01",
          name: "Sokha Chan (Monitor)",
          nameEnglish: "Sokha Chan (Monitor)",
          studentId: "CM-2026-01",
          email: "monitor@university.edu",
          phone: "+855 12 345 678",
          passwordHash: bcrypt.hashSync("Monitor123!", 10),
          role: "CLASS_MONITOR",
          accountStatus: "ACTIVE",
          isActive: true,
          major: "Computer Science",
          year: 3,
          dateOfBirth: null,
          failedActivationAttempts: 0,
          activationLockedUntil: null,
          mustChangePassword: false,
          tokenVersion: 1,
          createdAt: new Date().toISOString(),
        },
      ],
      semesters: [],
      subjects: [],
      enrollments: [],
      sessions: [],
      attendanceRecords: [],
      auditLogs: [],
      leaveRequests: [],
      announcements: [],
      holidays: [],
      otps: [],
      bootstrapInitialized: true,
    };
  }

  // Users
  getUsers() {
    return this.data.users;
  }

  findUserById(id) {
    return this.data.users.find((u) => u.id === id);
  }

  findUserByEmailOrPhone(identifier) {
    if (!identifier) return null;
    const clean = identifier.trim().toLowerCase();
    const cleanUpper = identifier.trim().toUpperCase();
    const cleanDigits = identifier.replace(/[\s\-()]/g, "");
    return this.data.users.find(
      (u) =>
        (u.email && u.email.toLowerCase() === clean) ||
        (u.studentId && u.studentId.trim().toUpperCase() === cleanUpper) ||
        (u.phone &&
          (u.phone.trim() === identifier.trim() ||
            (cleanDigits.length >= 8 &&
              u.phone.replace(/[\s\-()]/g, "") === cleanDigits))),
    );
  }

  findUserByStudentId(studentId) {
    if (!studentId) return null;
    const clean = studentId.trim().toUpperCase();
    return this.data.users.find(
      (u) => u.studentId && u.studentId.trim().toUpperCase() === clean,
    );
  }

  findUserByActivationToken(tokenHash) {
    if (!tokenHash) return null;
    return this.data.users.find(
      (u) =>
        (u.activationTokenHash && u.activationTokenHash === tokenHash) ||
        (u.invitationTokenHash && u.invitationTokenHash === tokenHash),
    );
  }

  findUserByResetToken(tokenHash) {
    if (!tokenHash) return null;
    return this.data.users.find(
      (u) =>
        (u.resetPasswordTokenHash && u.resetPasswordTokenHash === tokenHash) ||
        (u.resetTokenHash && u.resetTokenHash === tokenHash),
    );
  }

  findUserByInvitationToken(tokenHash) {
    if (!tokenHash) return null;
    return this.findUserByActivationToken(tokenHash);
  }

  addUser(user) {
    const defaultStatus =
      user?.role === "STUDENT" ? "PENDING_ACTIVATION" : "ACTIVE";
    const newUser = { isActive: true, accountStatus: defaultStatus, ...user };
    this.data.users.push(newUser);
    if (newUser.id) {
      this._dirtyUserIds.add(newUser.id);
      this._deletedUserIds.delete(newUser.id);
    }
    this.save("users", { userMutationOnly: true });
  }

  updateUser(id, updates) {
    const idx = this.data.users.findIndex((u) => u.id === id);
    if (idx !== -1) {
      this.data.users[idx] = { ...this.data.users[idx], ...updates };
      this._dirtyUserIds.add(id);
      this._deletedUserIds.delete(id);
      this.save("users", { userMutationOnly: true });
      return this.data.users[idx];
    }
    return null;
  }

  deleteUser(id) {
    const user = this.findUserById(id);
    if (!user) return false;
    // Prevent deleting students with active attendance records to preserve data integrity
    const records = (this.data.attendanceRecords || []).filter(
      (r) => r.studentId === id,
    );
    if (records.length > 0) {
      throw new Error(
        `Cannot delete student with ${records.length} existing attendance record(s). Please deactivate the student account instead.`,
      );
    }
    // Clean up enrollment mappings
    this.data.enrollments = (this.data.enrollments || []).filter(
      (e) => e.studentId !== id,
    );
    const idx = this.data.users.findIndex((u) => u.id === id);
    if (idx !== -1) {
      this.data.users.splice(idx, 1);
      this._deletedUserIds.add(id);
      this._dirtyUserIds.delete(id);
      this.save(["users", "enrollments"], { userMutationOnly: true });
      return true;
    }
    return false;
  }

  // Semesters & Lifecycle
  getSemesters() {
    return this.data.semesters || [];
  }

  findSemesterById(id) {
    return this.data.semesters.find((s) => s.id === id);
  }

  addSemester(sem) {
    const idx = (this.data.semesters || []).findIndex((s) => s.id === sem.id);
    if (idx !== -1) {
      this.data.semesters[idx] = { ...this.data.semesters[idx], ...sem };
    } else {
      this.data.semesters.push(sem);
    }
    this.save("semesters");
  }

  updateSemester(id, updates) {
    const idx = this.data.semesters.findIndex((s) => s.id === id);
    if (idx !== -1) {
      const existing = this.data.semesters[idx];
      // Guard against uncontrolled modification of COMPLETED semesters
      if (
        existing.status === "COMPLETED" &&
        updates.status !== "COMPLETED" &&
        !updates.forceAuditOverride
      ) {
        throw new Error(
          "Completed semesters are read-only to preserve historical academic records.",
        );
      }
      this.data.semesters[idx] = { ...existing, ...updates };
      this.save("semesters");
      return this.data.semesters[idx];
    }
    return null;
  }

  activateSemester(id) {
    const sem = this.findSemesterById(id);
    if (!sem) throw new Error("Semester not found");
    if (sem.status === "COMPLETED")
      throw new Error("Cannot reactivate a completed semester directly.");
    this.data.semesters.forEach((s) => {
      if (s.id === id) {
        s.status = "ACTIVE";
        s.isActive = true;
      } else if (s.status === "ACTIVE") {
        s.isActive = false;
      }
    });
    this.save("semesters");
    return this.findSemesterById(id);
  }

  completeSemester(id) {
    const sem = this.findSemesterById(id);
    if (!sem) throw new Error("Semester not found");
    sem.status = "COMPLETED";
    sem.isActive = false;
    this.save("semesters");
    return sem;
  }

  deleteSemester(id) {
    const sem = this.findSemesterById(id);
    if (!sem) return false;
    const subjects = (this.data.subjects || []).filter(
      (s) => s.semesterId === id,
    );
    if (subjects.length > 0) {
      throw new Error(
        `Cannot delete semester with ${subjects.length} associated course(s). Please delete or reassign courses first.`,
      );
    }
    const sessions = (this.data.sessions || []).filter(
      (s) => s.semesterId === id,
    );
    if (sessions.length > 0) {
      throw new Error(
        `Cannot delete semester with ${sessions.length} recorded session(s).`,
      );
    }
    const idx = this.data.semesters.findIndex((s) => s.id === id);
    if (idx !== -1) {
      this.data.semesters.splice(idx, 1);
      this.save("semesters");
      return true;
    }
    return false;
  }

  getSemesterStats(semesterId) {
    const sem = this.findSemesterById(semesterId);
    if (!sem) return null;
    const subjects = this.data.subjects.filter(
      (s) => s.semesterId === semesterId,
    );
    const sessions = this.data.sessions.filter(
      (s) => s.semesterId === semesterId,
    );
    const sessionIds = new Set(sessions.map((s) => s.id));
    const records = this.data.attendanceRecords.filter((r) =>
      sessionIds.has(r.sessionId),
    );
    const prCount = records.filter((r) => r.status === "PRESENT").length;
    const rate =
      records.length > 0 ? Math.round((prCount / records.length) * 100) : 100;
    return {
      semester: sem,
      totalSubjects: subjects.length,
      totalSessions: sessions.length,
      totalRecords: records.length,
      presentRecords: prCount,
      overallAttendanceRate: rate,
    };
  }

  // Subjects & Archival / Deletion Protection
  getSubjects() {
    return this.data.subjects || [];
  }

  findSubjectById(id) {
    return this.data.subjects.find((s) => s.id === id);
  }

  addSubject(sub) {
    const item = {
      isActive: true,
      description: "",
      ...sub,
    };
    const idx = (this.data.subjects || []).findIndex((s) => s.id === sub.id);
    if (idx !== -1) {
      this.data.subjects[idx] = { ...this.data.subjects[idx], ...item };
    } else {
      this.data.subjects.push(item);
    }
    this.save("subjects");
  }

  updateSubject(id, updates) {
    const idx = this.data.subjects.findIndex((s) => s.id === id);
    if (idx !== -1) {
      this.data.subjects[idx] = { ...this.data.subjects[idx], ...updates };
      this.save("subjects");
      return this.data.subjects[idx];
    }
    return null;
  }

  toggleSubjectActive(id) {
    const sub = this.findSubjectById(id);
    if (!sub) return null;
    sub.isActive = !sub.isActive;
    this.save("subjects");
    return sub;
  }

  deleteSubject(id) {
    // SECURITY & DATA INTEGRITY RULE:
    // Prevent deleting subjects in a way that destroys historical attendance records!
    const relatedSessions = this.data.sessions.filter(
      (s) => s.subjectId === id,
    );
    if (relatedSessions.length > 0) {
      throw new Error(
        `Cannot delete subject with ${relatedSessions.length} existing attendance session(s). Please deactivate or archive the subject instead.`,
      );
    }
    const idx = this.data.subjects.findIndex((s) => s.id === id);
    if (idx !== -1) {
      this.data.subjects.splice(idx, 1);
      this.save("subjects");
      return true;
    }
    return false;
  }

  // Enrollments
  getEnrollments() {
    if (!this.data.enrollments) this.data.enrollments = [];
    return this.data.enrollments;
  }

  getEnrollmentsBySubject(subjectId) {
    return this.getEnrollments().filter(
      (e) => e.subjectId === subjectId && e.status === "ENROLLED",
    );
  }

  getEnrollmentsBySemester(semesterId) {
    return this.getEnrollments().filter(
      (e) => e.semesterId === semesterId && e.status === "ENROLLED",
    );
  }

  isStudentEnrolled(studentId, subjectId, semesterId) {
    const enrollments = this.getEnrollments();
    return enrollments.some(
      (e) =>
        e.studentId === studentId &&
        e.subjectId === subjectId &&
        (!semesterId || e.semesterId === semesterId) &&
        e.status === "ENROLLED",
    );
  }

  batchEnrollStudents(studentIds, subjectId, semesterId) {
    const list = this.getEnrollments();
    const enrolledResults = [];
    studentIds.forEach((studentId) => {
      const existingIdx = list.findIndex(
        (e) =>
          e.studentId === studentId &&
          e.subjectId === subjectId &&
          e.semesterId === semesterId,
      );
      if (existingIdx !== -1) {
        list[existingIdx].status = "ENROLLED";
        list[existingIdx].updatedAt = new Date().toISOString();
        enrolledResults.push(list[existingIdx]);
      } else {
        const item = {
          id: `enr-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          studentId,
          subjectId,
          semesterId,
          status: "ENROLLED",
          enrolledAt: new Date().toISOString(),
        };
        list.push(item);
        enrolledResults.push(item);
      }
    });
    this.save("enrollments");
    return enrolledResults;
  }

  dropStudentEnrollment(studentId, subjectId, semesterId) {
    const list = this.getEnrollments();
    const item = list.find(
      (e) =>
        e.studentId === studentId &&
        e.subjectId === subjectId &&
        e.semesterId === semesterId,
    );
    if (item) {
      item.status = "DROPPED";
      item.updatedAt = new Date().toISOString();
      this.save("enrollments");
      return true;
    }
    return false;
  }

  // Sessions
  getSessions() {
    return this.data.sessions || [];
  }

  findSessionById(id) {
    return this.data.sessions.find((s) => s.id === id);
  }

  addSession(session) {
    const idx = (this.data.sessions || []).findIndex(
      (s) => s.id === session.id,
    );
    if (idx !== -1) {
      this.data.sessions[idx] = { ...this.data.sessions[idx], ...session };
    } else {
      this.data.sessions.unshift(session);
    }
    if (session.id) {
      this._dirtySessionIds.add(session.id);
      this._deletedSessionIds.delete(session.id);
    }
    this.save("sessions", { sessionMutationOnly: true });
  }

  updateSession(id, updates) {
    const idx = this.data.sessions.findIndex((s) => s.id === id);
    if (idx !== -1) {
      this.data.sessions[idx] = { ...this.data.sessions[idx], ...updates };
      this._dirtySessionIds.add(id);
      this._deletedSessionIds.delete(id);
      this.save("sessions", { sessionMutationOnly: true });
      return this.data.sessions[idx];
    }
    return null;
  }

  deleteSession(id) {
    const session = this.findSessionById(id);
    if (!session) return false;
    // Clean up attendance records for this session
    this.data.attendanceRecords = (this.data.attendanceRecords || []).filter(
      (r) => r.sessionId !== id,
    );
    const idx = this.data.sessions.findIndex((s) => s.id === id);
    if (idx !== -1) {
      this.data.sessions.splice(idx, 1);
      this._deletedSessionIds.add(id);
      this._dirtySessionIds.delete(id);
      this._deletedRecordSessionIds.add(id);
      this.save(["sessions", "attendanceRecords"], {
        sessionMutationOnly: true,
        recordMutationOnly: true,
      });
      return true;
    }
    return false;
  }

  deleteRecordsBySession(sessionId) {
    const before = (this.data.attendanceRecords || []).length;
    this.data.attendanceRecords = (this.data.attendanceRecords || []).filter(
      (r) => r.sessionId !== sessionId,
    );
    const removed = before - this.data.attendanceRecords.length;
    this._deletedRecordSessionIds.add(sessionId);
    this.save("attendanceRecords", { recordMutationOnly: true });
    return removed;
  }

  // Attendance Records
  getAttendanceRecords() {
    return this.data.attendanceRecords;
  }

  getRecordsBySession(sessionId) {
    return this.data.attendanceRecords.filter((r) => r.sessionId === sessionId);
  }

  getRecordsByStudent(studentId) {
    return this.data.attendanceRecords.filter((r) => r.studentId === studentId);
  }

  findRecord(sessionId, studentId) {
    return this.data.attendanceRecords.find(
      (r) => r.sessionId === sessionId && r.studentId === studentId,
    );
  }

  setAttendanceRecord(record) {
    const idx = this.data.attendanceRecords.findIndex(
      (r) =>
        r.sessionId === record.sessionId && r.studentId === record.studentId,
    );
    if (idx !== -1) {
      this.data.attendanceRecords[idx] = record;
    } else {
      this.data.attendanceRecords.push(record);
    }
    if (record.sessionId && record.studentId) {
      this._dirtyRecordKeys.add(`${record.sessionId}::${record.studentId}`);
    }
    this.save("attendanceRecords", { recordMutationOnly: true });
  }

  // Audit Logs
  getAuditLogs() {
    return this.data.auditLogs;
  }

  addAuditLog(log) {
    this.data.auditLogs.unshift(log);
    this.save("auditLogs");
  }

  // Leave / Permission & Excuse Requests
  getLeaveRequests() {
    if (!Array.isArray(this.data.leaveRequests)) this.data.leaveRequests = [];
    return this.data.leaveRequests;
  }

  findLeaveRequestById(id) {
    return this.getLeaveRequests().find((r) => r.id === id);
  }

  addLeaveRequest(request) {
    if (!Array.isArray(this.data.leaveRequests)) this.data.leaveRequests = [];
    this.data.leaveRequests.unshift(request);
    this.save("leaveRequests");
    return request;
  }

  updateLeaveRequest(id, updates) {
    const list = this.getLeaveRequests();
    const idx = list.findIndex((r) => r.id === id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...updates };
      this.save("leaveRequests");
      return list[idx];
    }
    return null;
  }

  deleteLeaveRequest(id) {
    const list = this.getLeaveRequests();
    const idx = list.findIndex((r) => r.id === id);
    if (idx !== -1) {
      list.splice(idx, 1);
      this.save("leaveRequests");
      return true;
    }
    return false;
  }

  // Class Announcements & Room-Change Notices
  getAnnouncements() {
    if (!Array.isArray(this.data.announcements)) this.data.announcements = [];
    return this.data.announcements;
  }

  findAnnouncementById(id) {
    return this.getAnnouncements().find((a) => a.id === id);
  }

  addAnnouncement(announcement) {
    if (!Array.isArray(this.data.announcements)) this.data.announcements = [];
    this.data.announcements.unshift(announcement);
    this.save("announcements");
    return announcement;
  }

  updateAnnouncement(id, updates) {
    const list = this.getAnnouncements();
    const idx = list.findIndex((a) => a.id === id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...updates };
      this.save("announcements");
      return list[idx];
    }
    return null;
  }

  deleteAnnouncement(id) {
    const list = this.getAnnouncements();
    const idx = list.findIndex((a) => a.id === id);
    if (idx !== -1) {
      list.splice(idx, 1);
      this.save("announcements");
      return true;
    }
    return false;
  }

  // University Holidays & Exam Weeks Calendar
  getHolidays() {
    if (!Array.isArray(this.data.holidays)) this.data.holidays = [];
    return this.data.holidays;
  }

  findHolidayById(id) {
    return this.getHolidays().find((h) => h.id === id);
  }

  findHolidayForDate(dateStr) {
    if (!dateStr) return null;
    const target = String(dateStr).slice(0, 10);
    return (
      this.getHolidays().find(
        (h) =>
          h &&
          h.startDate &&
          h.endDate &&
          target >= h.startDate &&
          target <= h.endDate,
      ) || null
    );
  }

  addHoliday(holiday) {
    if (!Array.isArray(this.data.holidays)) this.data.holidays = [];
    this.data.holidays.push(holiday);
    this.data.holidays.sort((a, b) =>
      String(a.startDate || "").localeCompare(String(b.startDate || "")),
    );
    this.save("holidays");
    return holiday;
  }

  updateHoliday(id, updates) {
    const list = this.getHolidays();
    const idx = list.findIndex((h) => h.id === id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...updates };
      list.sort((a, b) =>
        String(a.startDate || "").localeCompare(String(b.startDate || "")),
      );
      this.save("holidays");
      return list.find((h) => h.id === id) || null;
    }
    return null;
  }

  deleteHoliday(id) {
    const list = this.getHolidays();
    const idx = list.findIndex((h) => h.id === id);
    if (idx !== -1) {
      list.splice(idx, 1);
      this.save("holidays");
      return true;
    }
    return false;
  }

  // OTPs
  saveOtp(email, otp, ttlMs = 15 * 60 * 1000) {
    const clean = email.toLowerCase().trim();
    this.data.otps = this.data.otps.filter(
      (o) => o.email !== clean && o.expiresAt > Date.now(),
    );
    this.data.otps.push({
      email: clean,
      otp,
      attempts: 0,
      expiresAt: Date.now() + ttlMs,
    });
    this.save("otps");
  }

  verifyAndConsumeOtp(email, otpHash) {
    const clean = email.toLowerCase().trim();
    const idx = this.data.otps.findIndex(
      (o) => o.email === clean && o.expiresAt > Date.now(),
    );
    if (idx === -1) return false;

    const record = this.data.otps[idx];
    const target = String(otpHash || "").trim();
    const stored = String(record.otp || "");

    let isMatch = false;
    if (target.length === stored.length && target.length > 0) {
      // Constant-time match without importing extra modules here via Buffer
      let diff = 0;
      for (let i = 0; i < stored.length; i += 1) {
        diff |= stored.charCodeAt(i) ^ target.charCodeAt(i);
      }
      isMatch = diff === 0;
    }

    if (isMatch) {
      this.data.otps.splice(idx, 1);
      this.save("otps");
      return true;
    }

    // Track failed OTP attempts and invalidate after 5 failures
    record.attempts = (record.attempts || 0) + 1;
    if (record.attempts >= 5) {
      this.data.otps.splice(idx, 1);
    }
    this.save("otps");
    return false;
  }

  invalidateOtpsForEmail(email) {
    if (!email) return;
    const clean = email.toLowerCase().trim();
    const before = (this.data.otps || []).length;
    this.data.otps = (this.data.otps || []).filter(
      (o) => o.email !== clean && o.expiresAt > Date.now(),
    );
    if (this.data.otps.length !== before) {
      this.save("otps");
    }
  }

  getActiveOtp(email) {
    const clean = email.toLowerCase().trim();
    const found = this.data.otps.find(
      (o) => o.email === clean && o.expiresAt > Date.now(),
    );
    return found ? found.otp : null;
  }

  isBootstrapInitialized() {
    return this.data.bootstrapInitialized;
  }

  setBootstrapInitialized(val) {
    this.data.bootstrapInitialized = val;
    this.save();
  }
}

export const db = new Database();

export function seedMonitorOnly() {
  const users = db.getUsers();
  const monitorExists = users.some((u) => u.role === "CLASS_MONITOR");

  if (!monitorExists) {
    db.addUser({
      id: "usr-cm-01",
      name: "Sokha Chan (Monitor)",
      nameEnglish: "Sokha Chan (Monitor)",
      studentId: "CM-2026-01",
      email: "monitor@university.edu",
      phone: "+855 12 345 678",
      passwordHash: bcrypt.hashSync("Monitor123!", 10),
      role: "CLASS_MONITOR",
      major: "Computer Science",
      year: 3,
      createdAt: new Date().toISOString(),
    });
    db.setBootstrapInitialized(true);
  }
}

export function seedDefaults() {
  seedMonitorOnly();

  if (db.getSemesters().length === 0) {
    db.addSemester({
      id: "sem-2026-1",
      name: "Academic Year 2025-2026 · Semester 1",
      academicYear: "2025-2026",
      startDate: "2025-10-01",
      endDate: "2026-03-31",
      status: "ACTIVE",
      isActive: true,
    });
    db.addSemester({
      id: "sem-2026-2",
      name: "Academic Year 2025-2026 · Semester 2",
      academicYear: "2025-2026",
      startDate: "2026-04-01",
      endDate: "2026-08-31",
      status: "UPCOMING",
      isActive: false,
    });
  }

  if (db.getSubjects().length === 0) {
    db.addSubject({
      id: "sub-cs301",
      code: "CS301",
      name: "Advanced Web Engineering",
      description:
        "Full-stack application architecture, REST API design, and client state orchestration.",
      lecturer: "Dr. Aris Thorne",
      credits: 3,
      room: "Lab 402",
      schedule: "Monday & Wednesday · 08:30 - 10:00",
      semesterId: "sem-2026-1",
      isActive: true,
    });
    db.addSubject({
      id: "sub-cs302",
      code: "CS302",
      name: "Distributed Database Systems",
      description:
        "Relational modeling, distributed transactions, consistency models, and indexing.",
      lecturer: "Prof. Marina Vane",
      credits: 4,
      room: "Hall B",
      schedule: "Tuesday & Thursday · 10:15 - 12:15",
      semesterId: "sem-2026-1",
      isActive: true,
    });
    db.addSubject({
      id: "sub-cs303",
      code: "CS303",
      name: "Network Security & Cryptography",
      description:
        "Symmetric & asymmetric cryptography, PKI, token authentication, and attack mitigation.",
      lecturer: "Dr. Kenji Sato",
      credits: 3,
      room: "Room 305",
      schedule: "Friday · 08:00 - 11:00",
      semesterId: "sem-2026-1",
      isActive: true,
    });
  }

  const sampleStudents = [
    {
      name: "Dara Meng",
      nameEnglish: "Dara Meng",
      studentId: "STU-1001",
      email: "dara.student@university.edu",
      phone: "+855 12 111 222",
      dateOfBirth: "2004-05-15",
      gender: "MALE",
    },
    {
      name: "Bopha Pich",
      nameEnglish: "Bopha Pich",
      studentId: "STU-1002",
      email: "bopha.student@university.edu",
      phone: "+855 12 333 444",
      dateOfBirth: "2003-08-20",
      gender: "FEMALE",
    },
    {
      name: "Visal Chea",
      nameEnglish: "Visal Chea",
      studentId: "STU-1003",
      email: "visal.student@university.edu",
      phone: "+855 12 555 666",
      dateOfBirth: "2004-01-10",
      gender: "MALE",
    },
    {
      name: "Kanha Sovann",
      nameEnglish: "Kanha Sovann",
      studentId: "STU-1004",
      email: "kanha.student@university.edu",
      phone: "+855 12 777 888",
      dateOfBirth: "2003-11-25",
      gender: "FEMALE",
    },
    {
      name: "Rithy Long",
      nameEnglish: "Rithy Long",
      studentId: "STU-1005",
      email: "rithy.student@university.edu",
      phone: "+855 12 999 000",
      dateOfBirth: "2004-09-02",
      gender: "MALE",
    },
  ];

  sampleStudents.forEach((s) => {
    const studentUser = db
      .getUsers()
      .find(
        (u) => u.studentId === s.studentId || (u.email && u.email === s.email),
      );
    if (!studentUser) {
      const newUser = {
        id: `usr-${s.studentId.toLowerCase().replace("-", "")}`,
        name: s.name,
        nameEnglish: s.nameEnglish,
        studentId: s.studentId,
        email: s.email,
        phone: s.phone,
        dateOfBirth: s.dateOfBirth,
        gender: s.gender,
        passwordHash: bcrypt.hashSync("Student123!", 10),
        role: "STUDENT",
        accountStatus: "ACTIVE",
        major: "Computer Science",
        year: 3,
        createdAt: new Date().toISOString(),
      };
      db.addUser(newUser);
    }
  });

  // Ensure default students are enrolled in the default active subjects
  const allStudentUsers = db.getUsers().filter((u) => u.role === "STUDENT");
  const studentIds = allStudentUsers.map((u) => u.id);
  ["sub-cs301", "sub-cs302", "sub-cs303"].forEach((subId) => {
    db.batchEnrollStudents(studentIds, subId, "sem-2026-1");
  });

  // Sample sessions and historical attendance
  if (db.getSessions().length === 0) {
    const dates = [
      {
        date: "2026-10-14",
        topic: "Modern React Architecture",
        subId: "sub-cs301",
      },
      {
        date: "2026-10-16",
        topic: "RESTful API & Express Security",
        subId: "sub-cs301",
      },
      {
        date: "2026-10-21",
        topic: "Database Normalization & Indexing",
        subId: "sub-cs302",
      },
      {
        date: "2026-10-23",
        topic: "State Management & Offline Storage",
        subId: "sub-cs301",
      },
      {
        date: "2026-10-28",
        topic: "Asymmetric Cryptography & JWT",
        subId: "sub-cs303",
      },
    ];

    const students = db.getUsers().filter((u) => u.role === "STUDENT");

    dates.forEach((d, idx) => {
      const sessionId = `ses-seed-${idx + 1}`;
      db.addSession({
        id: sessionId,
        subjectId: d.subId,
        semesterId: "sem-2026-1",
        sessionDate: d.date,
        startTime: "08:30",
        endTime: "10:00",
        topic: d.topic,
        status: "CLOSED",
        qrSecret: `SECRET_${sessionId}`,
        qrExpiresAt: new Date(
          Date.now() - 3600000 * 24 * (idx + 1),
        ).toISOString(),
        createdAt: new Date(
          Date.now() - 3600000 * 24 * (idx + 1),
        ).toISOString(),
        finalizedAt: new Date(
          Date.now() - 3600000 * 24 * (idx + 1) + 5400000,
        ).toISOString(),
      });

      students.forEach((stu, sIdx) => {
        let status = "PRESENT";
        let method = "QR_SCAN";
        let notes = undefined;

        if (sIdx === 2 && (idx === 1 || idx === 3)) {
          status = "PERMISSION";
          method = "MANUAL_MONITOR";
          notes = "Family wedding prior approved";
        } else if (sIdx === 3 && idx === 2) {
          status = "EXCUSED";
          method = "MANUAL_MONITOR";
          notes = "Clinic medical excuse submitted";
        } else if (sIdx === 4 && (idx === 0 || idx === 2 || idx === 4)) {
          status = "ABSENT";
          method = "MANUAL_MONITOR";
        }

        db.setAttendanceRecord({
          id: `rec-${sessionId}-${stu.id}`,
          sessionId,
          studentId: stu.id,
          status,
          method,
          notes,
          checkInTime:
            status === "PRESENT" ? `${d.date}T08:35:10.000Z` : undefined,
          updatedAt: new Date().toISOString(),
        });
      });
    });
  }
}

if (IS_TEST) {
  process.on("exit", () => {
    try {
      if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
    } catch {}
  });
  seedDefaults();
}
