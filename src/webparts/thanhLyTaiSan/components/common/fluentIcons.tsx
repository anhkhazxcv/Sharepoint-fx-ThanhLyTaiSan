import * as React from 'react';
import { registerIcons } from '@fluentui/react';
import { CalendarIcon, CheckIcon, CloseIcon, DropdownIcon, NextIcon, PreviousIcon } from '../MagIcons';

// Tên riêng để không ghi đè bộ icon Fluent mà trang SharePoint đang dùng chung.
export const FLUENT_ICONS = {
  calendar: 'mag-calendar',
  check: 'mag-check',
  close: 'mag-close',
  previous: 'mag-previous',
  next: 'mag-next'
};

registerIcons({
  icons: {
    [FLUENT_ICONS.calendar]: <CalendarIcon size={14} />,
    [FLUENT_ICONS.check]: <CheckIcon size={10} />,
    [FLUENT_ICONS.close]: <CloseIcon size={12} />,
    [FLUENT_ICONS.previous]: <PreviousIcon size={12} />,
    [FLUENT_ICONS.next]: <NextIcon size={12} />
  }
});

export function renderDropdownCaret(): React.ReactElement {
  return <DropdownIcon size={10} />;
}
