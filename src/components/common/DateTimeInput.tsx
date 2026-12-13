import React from 'react';
import { Calendar, Clock } from 'lucide-react';
import { Input, InputProps } from './Input.js';

export interface DateTimeInputProps extends Omit<InputProps, 'type' | 'leftIcon'> {
  mode?: 'date' | 'time' | 'datetime-local';
}

export const DateTimeInput = React.forwardRef<HTMLInputElement, DateTimeInputProps>(
  ({ mode = 'date', ...props }, ref) => {
    const icon = mode === 'time' ? <Clock className="w-4 h-4" /> : <Calendar className="w-4 h-4" />;

    return <Input ref={ref} type={mode} leftIcon={icon} {...props} />;
  }
);

DateTimeInput.displayName = 'DateTimeInput';
