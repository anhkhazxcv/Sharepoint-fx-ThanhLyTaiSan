import * as React from 'react';
import { DatePicker, DayOfWeek, defaultDatePickerStrings, type IDatePickerStrings } from '@fluentui/react';
import { CloseIcon } from '../MagIcons';
import { formatDateOnly, parseDateOnly, parseTypedDate, toDateOnly } from '../utils/dateOnly';
import { FLUENT_ICONS } from './fluentIcons';
import layerStyles from './fluentLayer.module.scss';
import styles from './DateField.module.scss';

// Import thẳng từ './DateField', không qua common/index: lịch khá nặng, chỉ trang admin mới tải.

export interface IDateFieldProps {
  label: string;
  /** Dạng yyyy-MM-dd, rỗng là chưa chọn. */
  value: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

const MONTHS: string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

const STRINGS: IDatePickerStrings = {
  ...defaultDatePickerStrings,
  months: MONTHS.map((month: string) => 'Tháng ' + month),
  shortMonths: MONTHS.map((month: string) => 'Th ' + month),
  days: ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'],
  shortDays: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
  goToToday: 'Hôm nay',
  prevMonthAriaLabel: 'Tháng trước',
  nextMonthAriaLabel: 'Tháng sau',
  prevYearAriaLabel: 'Năm trước',
  nextYearAriaLabel: 'Năm sau',
  prevYearRangeAriaLabel: 'Các năm trước',
  nextYearRangeAriaLabel: 'Các năm sau',
  closeButtonAriaLabel: 'Đóng lịch',
  monthPickerHeaderAriaLabel: '{0}, chọn năm',
  yearPickerHeaderAriaLabel: '{0}, chọn tháng',
  invalidInputErrorMessage: 'Ngày không hợp lệ, nhập dạng ngày/tháng/năm.',
  isResetStatusMessage: 'Ngày "{0}" không hợp lệ, đã trả về "{1}".',
  isOutOfBoundsErrorMessage: 'Ngày nằm ngoài khoảng cho phép.'
};

const ICONS = {
  leftNavigation: FLUENT_ICONS.previous,
  rightNavigation: FLUENT_ICONS.next,
  closeIcon: FLUENT_ICONS.close
};

/** Ô chọn ngày (Fluent DatePicker), gõ tay được theo dạng ngày/tháng/năm. */
export function DateField(props: IDateFieldProps): React.ReactElement {
  const date: Date | undefined = React.useMemo(() => parseDateOnly(props.value), [props.value]);
  const minDate: Date | undefined = React.useMemo(() => parseDateOnly(props.min), [props.min]);
  const maxDate: Date | undefined = React.useMemo(() => parseDateOnly(props.max), [props.max]);

  return (
    <div className={styles.field}>
      <DatePicker
        label={props.label}
        placeholder="dd/mm/yyyy"
        // null (không phải undefined) để Fluent hiểu là ô được điều khiển từ ngoài, "Xóa bộ lọc" mới có tác dụng
        value={(date || null) as Date | undefined}
        minDate={minDate}
        maxDate={maxDate}
        disabled={props.disabled}
        allowTextInput
        firstDayOfWeek={DayOfWeek.Monday}
        showMonthPickerAsOverlay
        strings={STRINGS}
        formatDate={formatDateOnly}
        parseDateFromString={(text: string): Date | null => parseTypedDate(text) || null}
        textField={{ iconProps: { iconName: FLUENT_ICONS.calendar } }}
        calendarProps={{ strings: STRINGS, navigationIcons: ICONS }}
        calloutProps={{ className: layerStyles.callout }}
        onSelectDate={(selected): void => {
          const nextValue: string = selected ? toDateOnly(selected) : '';

          if (nextValue !== props.value) {
            props.onChange(nextValue);
          }
        }}
      />
      {props.value && !props.disabled && (
        <button
          type="button"
          className={styles.clearButton}
          aria-label={'Xóa ' + props.label.toLowerCase()}
          onClick={(): void => props.onChange('')}
        >
          <CloseIcon size={10} />
        </button>
      )}
    </div>
  );
}
