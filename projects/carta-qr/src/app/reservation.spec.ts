import { wantsReserva } from './delivery-info';
import {
  bogotaTime,
  bogotaToday,
  dayChips,
  hour12,
  longDate,
  type ReservationSettings,
} from './reservation';

const S: ReservationSettings = {
  enabled: true,
  minAdvanceMin: 60,
  durationMin: 120,
  maxDays: 3,
  openTime: '12:00',
  closeTime: '21:00',
  days: '123456',
  slotMin: 30,
  maxParty: 10,
  arriveBeforeMin: 15,
};

describe('reservas', () => {
  it('el link ?reserva abre las reservas', () => {
    expect(wantsReserva('?reserva')).toBe(true);
    expect(wantsReserva('?modo=reserva')).toBe(true);
    expect(wantsReserva('?domicilio')).toBe(false);
  });

  it('los días: hoy, mañana y los siguientes, sin pasar del máximo; el domingo cerrado', () => {
    // Sábado 26 de diciembre de 2026, 10:00 en Colombia.
    const now = Date.parse('2026-12-26T15:00:00Z');
    expect(bogotaToday(now)).toBe('2026-12-26');
    const chips = dayChips(now, S);
    expect(chips.map((c) => c.label)).toEqual(['Hoy', 'Mañana', 'Lun 28', 'Mar 29']);
    expect(chips[1]).toMatchObject({ date: '2026-12-27', open: false });
    expect(chips[0]).toMatchObject({ open: true, month: 'dic' });
  });

  it('horas y fechas como se dicen', () => {
    expect(hour12('19:30')).toBe('7:30 p. m.');
    expect(hour12('12:00')).toBe('12:00 p. m.');
    expect(hour12('09:05')).toBe('9:05 a. m.');
    expect(longDate('2026-12-24')).toBe('jueves 24 de diciembre');
    expect(bogotaTime('2026-12-24T23:45:00.000Z')).toBe('18:45');
  });
});
