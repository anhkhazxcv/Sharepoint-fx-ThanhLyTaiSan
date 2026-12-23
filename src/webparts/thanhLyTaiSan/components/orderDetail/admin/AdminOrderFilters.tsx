import * as React from 'react';
import { FilterPanel, SelectField } from '../../common';
import type { IAdminOrderList } from '../../hooks/useAdminOrderList';

export interface IAdminOrderFiltersProps {
  list: IAdminOrderList;
  totalCount: number;
}

export function AdminOrderFilters(props: IAdminOrderFiltersProps): React.ReactElement {
  const { list } = props;
  const resultCount: number = list.filteredOrders.length;

  return (
    <FilterPanel
      searchValue={list.searchValue}
      searchPlaceholder="Mã đơn, người mua, email"
      onSearchChange={list.setSearchValue}
      activeCount={[list.paymentFilter, list.handoverFilter].filter(Boolean).length}
      resultText={(resultCount === props.totalCount ? '' : String(resultCount) + ' / ') + String(props.totalCount) + ' giao dịch'}
      onClear={list.clearFilters}
    >
      <SelectField
        label="Thanh toán"
        value={list.paymentFilter}
        options={list.paymentStatuses}
        emptyLabel="Tất cả"
        onChange={list.setPaymentFilter}
      />
      <SelectField
        label="Bàn giao"
        value={list.handoverFilter}
        options={list.handoverStatuses}
        emptyLabel="Tất cả"
        onChange={list.setHandoverFilter}
      />
    </FilterPanel>
  );
}
