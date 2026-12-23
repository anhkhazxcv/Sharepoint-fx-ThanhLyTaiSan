import * as React from 'react';
import { Checkbox } from '@fluentui/react';
import { FLUENT_ICONS } from './fluentIcons';
import styles from './CheckboxField.module.scss';

export interface ICheckboxFieldProps {
  label?: string;
  ariaLabel?: string;
  checked: boolean;
  /** Đang chọn một phần danh sách. */
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: (isChecked: boolean) => void;
}

export function CheckboxField(props: ICheckboxFieldProps): React.ReactElement {
  const isPartial: boolean = !!props.indeterminate && !props.checked;

  return (
    <Checkbox
      className={styles.checkbox + (props.label ? '' : ' ' + styles.iconOnly)}
      label={props.label}
      ariaLabel={props.ariaLabel}
      checked={props.checked}
      indeterminate={isPartial}
      disabled={props.disabled}
      checkmarkIconProps={{ iconName: FLUENT_ICONS.check }}
      // Đang chọn một phần thì lần bấm kế tiếp là chọn hết
      onChange={(_event, isChecked): void => props.onChange(isPartial || !!isChecked)}
    />
  );
}
