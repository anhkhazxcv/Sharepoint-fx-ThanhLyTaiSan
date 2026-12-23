import * as React from 'react';
import { Dropdown, ResponsiveMode, type ICalloutProps, type IDropdownOption } from '@fluentui/react';
import { renderDropdownCaret } from './fluentIcons';
import layerStyles from './fluentLayer.module.scss';
import styles from './SelectField.module.scss';

export interface ISelectOption {
  value: string;
  label: string;
}

interface ISelectFieldBaseProps {
  /** Nhãn hiện phía trên. Không có nhãn thì phải truyền ariaLabel. */
  label?: string;
  ariaLabel?: string;
  options: Array<ISelectOption | string>;
  placeholder?: string;
  disabled?: boolean;
  isCompact?: boolean;
  className?: string;
}

export interface ISelectFieldProps extends ISelectFieldBaseProps {
  value: string;
  /** Chữ của lựa chọn rỗng đứng đầu danh sách, ví dụ "Tất cả". */
  emptyLabel?: string;
  onChange: (value: string) => void;
}

export interface IMultiSelectFieldProps extends ISelectFieldBaseProps {
  values: string[];
  onToggle: (value: string, isSelected: boolean) => void;
}

const CALLOUT_PROPS: ICalloutProps = {
  className: layerStyles.callout,
  calloutMaxHeight: 320
};

function toFluentOptions(options: Array<ISelectOption | string>): IDropdownOption[] {
  return options.map((option: ISelectOption | string) =>
    typeof option === 'string' ? { key: option, text: option } : { key: option.value, text: option.label }
  );
}

function getClassName(props: ISelectFieldBaseProps): string {
  return [styles.field, props.isCompact ? styles.compact : '', props.className || ''].join(' ').trim();
}

/** Ô chọn một giá trị (Fluent Dropdown phủ màu MAG). */
export function SelectField(props: ISelectFieldProps): React.ReactElement {
  const options: IDropdownOption[] = toFluentOptions(props.options);

  return (
    <div className={getClassName(props)}>
      <Dropdown
        label={props.label}
        ariaLabel={props.ariaLabel}
        placeholder={props.placeholder}
        disabled={props.disabled}
        options={props.emptyLabel ? [{ key: '', text: props.emptyLabel } as IDropdownOption].concat(options) : options}
        selectedKey={props.value}
        responsiveMode={ResponsiveMode.large}
        calloutProps={CALLOUT_PROPS}
        onRenderCaretDown={renderDropdownCaret}
        onChange={(_event, option): void => {
          if (option && String(option.key) !== props.value) {
            props.onChange(String(option.key));
          }
        }}
      />
    </div>
  );
}

/** Ô chọn nhiều giá trị. */
export function MultiSelectField(props: IMultiSelectFieldProps): React.ReactElement {
  return (
    <div className={getClassName(props)}>
      <Dropdown
        multiSelect
        label={props.label}
        ariaLabel={props.ariaLabel}
        placeholder={props.placeholder}
        disabled={props.disabled}
        options={toFluentOptions(props.options)}
        selectedKeys={props.values}
        responsiveMode={ResponsiveMode.large}
        calloutProps={CALLOUT_PROPS}
        onRenderCaretDown={renderDropdownCaret}
        onRenderTitle={(selected?: IDropdownOption[]): React.ReactElement => (
          <span>
            {(selected || []).length > 1 && <span className={styles.count}>({(selected || []).length}) </span>}
            {(selected || []).map((option: IDropdownOption) => option.text).join(', ')}
          </span>
        )}
        onChange={(_event, option): void => {
          if (option) {
            props.onToggle(String(option.key), !!option.selected);
          }
        }}
      />
    </div>
  );
}
