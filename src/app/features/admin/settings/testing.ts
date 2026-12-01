import type { Settings } from '../../../core/api/types';

/** Ajustes por defecto para las pruebas. */
export const SETTINGS: Settings = {
  kdsDelayedMin: 8,
  kdsLateMin: 15,
  kdsBellEnabled: true,
  kdsRecallMin: 30,
  openingFloatMinCop: 20_000,
  openingFloatMaxCop: 500_000,
  cashWarnDiffCop: 2_000,
  cashApprovalDiffCop: 20_000,
  blockCloseWithOpenOrders: true,
  tipEnabled: false,
  tipSuggestedBp: 1000,
  incEnabled: false,
  incRateBp: 800,
  deliveryFeeDefaultCop: 0,
  depleteOn: 'SEND_TO_KITCHEN',
};
