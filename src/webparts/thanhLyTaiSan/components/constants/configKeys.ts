/** Tên các dòng trong lstConfig. */
export const CONFIG_KEYS = {
  startOrder: 'StartOrder',
  stopSelling: 'StopSelling',
  maxOrder: 'MaxOrder',
  blacklist: 'BlackListUser',
  lowStockThreshold: 'LowStockThreshold'
} as const;

export type TConfigKey = typeof CONFIG_KEYS[keyof typeof CONFIG_KEYS];
