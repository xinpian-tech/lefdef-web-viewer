// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as LabelPrimitive from '@radix-ui/react-label';
import { cn } from '@/lib/utils';

export const Label = React.forwardRef<
  React.ComponentRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(
      'text-[13px] leading-[18px] text-[rgba(0,0,0,0.85)] font-normal select-none peer-disabled:opacity-45',
      className,
    )}
    {...props}
  />
));
Label.displayName = LabelPrimitive.Root.displayName;

export interface FormColonLabelProps extends React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> {
  size?: 'regular' | 'small';
}

export const FormColonLabel = React.forwardRef<
  React.ComponentRef<typeof LabelPrimitive.Root>,
  FormColonLabelProps
>(({ className, size = 'regular', ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(
      'text-right font-normal text-[rgba(0,0,0,0.85)] select-none whitespace-nowrap',
      size === 'regular' ? 'text-[13px] leading-[18px]' : 'text-[11px] leading-[14px]',
      className,
    )}
    {...props}
  />
));
FormColonLabel.displayName = 'FormColonLabel';
