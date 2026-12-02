import {
  Component,
  computed,
  type ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { newKey } from './qr-order';
import {
  bogotaTime,
  call,
  type DayChip,
  dayChips,
  type FreeTable,
  hour12,
  longDate,
  type Reservation,
  type ReservationSettings,
  type SlotsResponse,
  STATUS_TEXT,
} from './reservation';

type Step = 'cuando' | 'mesa' | 'datos' | 'listo';

/**
 * «Reservar una mesa» (experimental), en pantalla completa y por pasos grandes: personas, día y
 * hora; mesa; nombre y celular. Siempre con «Atrás» e «Inicio» y el logo de Continental.
 */
@Component({
  selector: 'carta-reservation-view',
  template: `
    <dialog #dialog class="screen" aria-labelledby="reserva-titulo">
      <div class="flex h-full max-h-[inherit] flex-col">
        <div class="flex items-center gap-2 px-4 pt-4 pb-3">
          @if (step() !== 'listo') {
            <button
              type="button"
              class="btn flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border border-control pr-5 pl-3.5 text-[15px] font-bold"
              (click)="back()"
            >
              <span aria-hidden="true">‹</span> Atrás
            </button>
          }
          <button
            type="button"
            class="btn flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border border-control px-4 text-[15px] font-bold"
            (click)="goHome()"
          >
            <span aria-hidden="true">⌂</span> Inicio
          </button>
          <span class="ml-auto flex shrink-0 items-center">
            <img
              src="brand/logo.webp"
              width="800"
              height="267"
              alt="Continental"
              class="logo-sobre-oscuro h-10 w-auto"
            />
            <img
              src="brand/logo-tinta.webp"
              width="800"
              height="267"
              alt="Continental"
              class="logo-sobre-claro h-10 w-auto"
            />
          </span>
        </div>

        <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pb-6">
          @switch (step()) {
            @case ('cuando') {
              <div>
                <p class="text-[13px] font-extrabold tracking-[0.08em] text-primary">PASO 1 DE 3</p>
                <h2 id="reserva-titulo" class="title text-[28px] leading-tight">Reserva tu mesa</h2>
                <p class="text-[14px] text-muted">
                  Elige cuántos son, el día y la hora. Debes llegar
                  {{ settings().arriveBeforeMin }} minutos antes.
                </p>
              </div>

              <div class="flex flex-col gap-2">
                <p id="res-personas" class="text-[15px] font-bold">¿Cuántas personas?</p>
                <div
                  class="flex items-center gap-3 self-start rounded-full border border-control"
                  role="group"
                  aria-labelledby="res-personas"
                >
                  <button
                    type="button"
                    class="btn grid size-14 place-items-center rounded-full text-[24px] font-bold disabled:text-muted"
                    aria-label="Una persona menos"
                    [disabled]="people() <= 1"
                    (click)="setPeople(people() - 1)"
                  >
                    −
                  </button>
                  <span class="w-10 text-center text-[24px] font-extrabold tabular-nums">{{
                    people()
                  }}</span>
                  <button
                    type="button"
                    class="btn grid size-14 place-items-center rounded-full text-[24px] font-bold disabled:text-muted"
                    aria-label="Una persona más"
                    [disabled]="people() >= settings().maxParty"
                    (click)="setPeople(people() + 1)"
                  >
                    +
                  </button>
                </div>
                <p class="text-[13px] text-muted">
                  Más de {{ settings().maxParty }}: escríbenos y lo organizamos.
                </p>
              </div>

              <div class="flex flex-col gap-2">
                <p id="res-dia" class="text-[15px] font-bold">¿Qué día?</p>
                <div
                  class="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1"
                  role="radiogroup"
                  aria-labelledby="res-dia"
                >
                  @for (d of days(); track d.date) {
                    <button
                      type="button"
                      role="radio"
                      class="btn flex min-h-16 min-w-20 shrink-0 flex-col items-center justify-center rounded-[18px] border-2 px-3 text-[15px] font-bold disabled:opacity-40 aria-checked:border-primary aria-checked:bg-primary aria-checked:text-on-primary"
                      [class.border-control]="date() !== d.date"
                      [attr.aria-checked]="date() === d.date"
                      [attr.aria-label]="dayLabel(d)"
                      [disabled]="!d.open"
                      (click)="pickDay(d.date)"
                    >
                      <span>{{ d.label }}</span>
                      <span class="text-[12px] font-semibold opacity-80">{{
                        d.open ? d.month : 'Cerrado'
                      }}</span>
                    </button>
                  }
                </div>
              </div>

              @if (date()) {
                <div class="flex flex-col gap-2">
                  <p id="res-hora" class="text-[15px] font-bold">
                    ¿A qué hora? <span class="font-normal text-muted">({{ long(date()) }})</span>
                  </p>
                  @if (loading()) {
                    <p class="text-[14px] text-muted" role="status">Buscando mesas libres…</p>
                  } @else if (slots()?.closedReason; as why) {
                    <p class="rounded-[16px] bg-surface p-4 text-[14px] leading-relaxed">
                      {{ why }}
                    </p>
                  } @else {
                    <div
                      class="grid grid-cols-3 gap-2"
                      role="radiogroup"
                      aria-labelledby="res-hora"
                    >
                      @for (s of slots()?.slots ?? []; track s.time) {
                        <button
                          type="button"
                          role="radio"
                          class="btn flex min-h-14 flex-col items-center justify-center rounded-[16px] border-2 text-[15px] font-bold disabled:opacity-40 aria-checked:border-primary aria-checked:bg-primary aria-checked:text-on-primary"
                          [class.border-control]="time() !== s.time"
                          [attr.aria-checked]="time() === s.time"
                          [disabled]="s.tables === 0"
                          (click)="time.set(s.time)"
                        >
                          <span>{{ h12(s.time) }}</span>
                          <span class="text-[11px] font-semibold opacity-80">{{
                            s.tables === 0
                              ? 'Lleno'
                              : s.tables === 1
                                ? '1 mesa'
                                : s.tables + ' mesas'
                          }}</span>
                        </button>
                      }
                    </div>
                  }
                </div>
              }
            }
            @case ('mesa') {
              <div>
                <p class="text-[13px] font-extrabold tracking-[0.08em] text-primary">PASO 2 DE 3</p>
                <h2 id="reserva-titulo" class="title text-[28px] leading-tight">Elige tu mesa</h2>
                <p class="text-[14px] text-muted">
                  {{ people() }} {{ people() === 1 ? 'persona' : 'personas' }} ·
                  {{ long(date()) }} · {{ h12(time()) }}
                </p>
              </div>
              @if (loading()) {
                <p class="text-[14px] text-muted" role="status">Buscando mesas libres…</p>
              } @else {
                <div class="flex flex-col gap-2" role="radiogroup" aria-label="Mesas libres">
                  <button
                    type="button"
                    role="radio"
                    class="btn flex min-h-16 flex-col items-start justify-center rounded-[18px] border-2 px-5 text-left aria-checked:border-primary"
                    [class.border-control]="tableId() !== null"
                    [attr.aria-checked]="tableId() === null"
                    (click)="tableId.set(null)"
                  >
                    <span class="text-[17px] font-extrabold">La que esté libre</span>
                    <span class="text-[13px] text-muted">Te damos la mejor para tu grupo</span>
                  </button>
                  @for (t of tables(); track t.id) {
                    <button
                      type="button"
                      role="radio"
                      class="btn flex min-h-16 flex-col items-start justify-center rounded-[18px] border-2 px-5 text-left aria-checked:border-primary"
                      [class.border-control]="tableId() !== t.id"
                      [attr.aria-checked]="tableId() === t.id"
                      (click)="tableId.set(t.id)"
                    >
                      <span class="text-[17px] font-extrabold">{{ t.label }}</span>
                      <span class="text-[13px] text-muted"
                        >{{ t.seats }} puestos · {{ t.zone }}</span
                      >
                    </button>
                  }
                </div>
              }
            }
            @case ('datos') {
              <div>
                <p class="text-[13px] font-extrabold tracking-[0.08em] text-primary">PASO 3 DE 3</p>
                <h2 id="reserva-titulo" class="title text-[28px] leading-tight">Tus datos</h2>
                <p class="text-[14px] text-muted">
                  {{ people() }} {{ people() === 1 ? 'persona' : 'personas' }} ·
                  {{ long(date()) }} · {{ h12(time()) }} · {{ tableText() }}
                </p>
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="res-nombre" class="text-[15px] font-bold"
                  >Nombre de quien reserva</label
                >
                <input
                  id="res-nombre"
                  class="field"
                  autocomplete="name"
                  maxlength="80"
                  [value]="name()"
                  (input)="name.set($any($event.target).value)"
                />
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="res-celular" class="text-[15px] font-bold">Celular de contacto</label>
                <input
                  id="res-celular"
                  class="field"
                  type="tel"
                  inputmode="tel"
                  autocomplete="tel"
                  maxlength="20"
                  placeholder="300 123 4567"
                  [value]="phone()"
                  (input)="phone.set($any($event.target).value)"
                />
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="res-nota" class="text-[15px] font-bold"
                  >Nota <span class="font-normal text-muted">(opcional)</span></label
                >
                <input
                  id="res-nota"
                  class="field"
                  maxlength="200"
                  placeholder="Ej. cumpleaños, silla para bebé"
                  [value]="notes()"
                  (input)="notes.set($any($event.target).value)"
                />
              </div>
              <p class="rounded-[16px] bg-surface p-4 text-[14px] leading-relaxed">
                <strong>Llega a más tardar a las {{ h12(arriveBy()) }}</strong>
                ({{ settings().arriveBeforeMin }} minutos antes). Si no has llegado, la mesa se
                libera para otra persona.
              </p>
            }
            @case ('listo') {
              @if (done(); as r) {
                <div>
                  <p class="text-[13px] font-extrabold tracking-[0.08em] text-primary">
                    RESERVA N.º {{ r.number }}
                  </p>
                  <h2 id="reserva-titulo" class="title mt-1 text-[30px] leading-tight">
                    ¡Tu mesa está apartada!
                  </h2>
                  <p class="mt-2 text-[15px] text-muted">{{ statusText(r) }}</p>
                </div>
                <div class="rounded-[20px] border border-line p-4 text-[15px] leading-relaxed">
                  <p class="text-[18px] font-extrabold">{{ r.customerName }}</p>
                  <p>{{ long(r.date) }} · {{ h12(r.time) }}</p>
                  <p>
                    {{ r.people }} {{ r.people === 1 ? 'persona' : 'personas' }} · {{ r.table }}
                  </p>
                </div>
                <p class="rounded-[16px] border-2 border-primary p-4 text-[15px] leading-relaxed">
                  <strong>Llega a más tardar a las {{ h12(bogota(r.arriveBy)) }}.</strong> Si no has
                  llegado a esa hora, la reserva se libera.
                </p>
              }
            }
          }
          @if (error()) {
            <p
              class="rounded-[16px] border-2 border-primary p-4 text-[14px] leading-relaxed"
              role="alert"
            >
              <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
            </p>
          }
        </div>

        <div
          class="flex flex-col gap-2 border-t border-line px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          @switch (step()) {
            @case ('cuando') {
              <button
                type="button"
                class="btn min-h-14 rounded-full bg-primary px-5 text-[16px] font-bold text-on-primary disabled:opacity-50"
                [disabled]="!time()"
                (click)="toTables()"
              >
                Continuar
              </button>
            }
            @case ('mesa') {
              <button
                type="button"
                class="btn min-h-14 rounded-full bg-primary px-5 text-[16px] font-bold text-on-primary"
                (click)="step.set('datos')"
              >
                Continuar
              </button>
            }
            @case ('datos') {
              <button
                type="button"
                class="btn min-h-14 rounded-full bg-primary px-5 text-[16px] font-bold text-on-primary disabled:opacity-60"
                [disabled]="sending()"
                [attr.aria-busy]="sending()"
                (click)="submit()"
              >
                {{ sending() ? 'Reservando…' : 'Reservar' }}
              </button>
            }
            @case ('listo') {
              <button
                type="button"
                class="btn min-h-14 rounded-full bg-primary px-5 text-[16px] font-bold text-on-primary"
                (click)="goHome()"
              >
                Ver la carta
              </button>
            }
          }
        </div>
      </div>
    </dialog>
  `,
  styles: `
    .field {
      min-height: 3.25rem;
      width: 100%;
      border-radius: 9999px;
      border: 1px solid var(--carta-control, currentColor);
      background: var(--carta-surface, transparent);
      padding: 0 1.25rem;
      font-size: 17px;
    }
  `,
})
export class ReservationView {
  readonly code = input.required<string>();
  /** «Inicio»: vuelve a la carta. */
  readonly home = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly fetchFn: typeof fetch = (...a) => fetch(...a);
  protected readonly settings = signal<ReservationSettings>({
    enabled: false,
    minAdvanceMin: 0,
    durationMin: 120,
    maxDays: 30,
    openTime: '12:00',
    closeTime: '21:00',
    days: '0123456',
    slotMin: 30,
    maxParty: 10,
    arriveBeforeMin: 15,
  });
  protected readonly step = signal<Step>('cuando');
  protected readonly people = signal(2);
  protected readonly date = signal('');
  protected readonly time = signal('');
  protected readonly slots = signal<SlotsResponse | null>(null);
  protected readonly tables = signal<FreeTable[]>([]);
  protected readonly tableId = signal<string | null>(null);
  protected readonly name = signal('');
  protected readonly phone = signal('');
  protected readonly notes = signal('');
  protected readonly loading = signal(false);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly done = signal<Reservation | null>(null);
  private key: string | null = null;
  private now = Date.now();

  protected readonly days = computed(() => dayChips(this.now, this.settings()));
  protected readonly h12 = hour12;
  protected readonly long = longDate;
  protected readonly bogota = bogotaTime;
  protected readonly tableText = computed(
    () => this.tables().find((t) => t.id === this.tableId())?.label ?? 'la mesa que esté libre',
  );
  /** La hora límite para llegar: la hora elegida menos los minutos de anticipación. */
  protected readonly arriveBy = computed(() => {
    const [h, m] = this.time().split(':').map(Number) as [number, number];
    const total = h * 60 + m - this.settings().arriveBeforeMin;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  });

  private get base() {
    return `/api/public/carta/${encodeURIComponent(this.code())}/reservas`;
  }

  async show() {
    this.now = Date.now();
    this.step.set('cuando');
    this.error.set(null);
    this.done.set(null);
    this.time.set('');
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem(this.savedKey()) ?? '{}') as {
        name?: string;
        phone?: string;
      };
      if (saved.name && !this.name()) this.name.set(saved.name);
      if (saved.phone && !this.phone()) this.phone.set(saved.phone);
    } catch {
      /* sin almacenamiento */
    }
    const d = this.dialog().nativeElement;
    if (!d.open) d.showModal?.();
    try {
      this.settings.set(await call<ReservationSettings>(this.fetchFn, this.base));
    } catch (e) {
      this.error.set((e as Error).message);
    }
    const first = this.days().find((x) => x.open);
    if (first && !this.date()) void this.pickDay(first.date);
    else if (this.date()) void this.loadSlots();
  }

  close() {
    this.dialog().nativeElement.close?.();
  }

  private savedKey() {
    return `carta:${this.code()}:reserva`;
  }

  protected dayLabel(d: DayChip) {
    return d.open ? `${d.label}, ${longDate(d.date)}` : `${longDate(d.date)}: cerrado`;
  }

  protected setPeople(n: number) {
    this.people.set(n);
    this.time.set('');
    void this.loadSlots();
  }

  protected pickDay(date: string) {
    this.date.set(date);
    this.time.set('');
    return this.loadSlots();
  }

  private async loadSlots() {
    if (!this.date()) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const q = new URLSearchParams({ fecha: this.date(), personas: String(this.people()) });
      this.slots.set(await call<SlotsResponse>(this.fetchFn, `${this.base}/horarios?${q}`));
    } catch (e) {
      this.slots.set(null);
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  protected async toTables() {
    this.step.set('mesa');
    this.tableId.set(null);
    this.loading.set(true);
    this.error.set(null);
    try {
      const q = new URLSearchParams({
        fecha: this.date(),
        hora: this.time(),
        personas: String(this.people()),
      });
      const r = await call<{ tables: FreeTable[] }>(this.fetchFn, `${this.base}/mesas?${q}`);
      this.tables.set(r.tables);
      if (!r.tables.length) {
        this.error.set('Esa hora se acaba de llenar. Elige otra hora.');
        this.step.set('cuando');
        void this.loadSlots();
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  protected async submit() {
    if (this.name().trim().length < 2) return this.error.set('Escribe el nombre de quien reserva.');
    if (!/^\+?\d{7,13}$/.test(this.phone().replace(/[\s().-]/g, '')))
      return this.error.set('Escribe un celular válido (ej. 300 123 4567).');
    this.sending.set(true);
    this.error.set(null);
    this.key ??= newKey();
    try {
      const r = await call<Reservation>(this.fetchFn, this.base, {
        method: 'POST',
        body: JSON.stringify({
          key: this.key,
          date: this.date(),
          time: this.time(),
          people: this.people(),
          tableId: this.tableId(),
          customerName: this.name().trim(),
          phone: this.phone(),
          notes: this.notes().trim() || null,
        }),
      });
      this.key = null;
      this.done.set(r);
      this.step.set('listo');
      try {
        globalThis.localStorage?.setItem(
          this.savedKey(),
          JSON.stringify({ name: this.name().trim(), phone: this.phone() }),
        );
      } catch {
        /* sin almacenamiento */
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.sending.set(false);
    }
  }

  protected statusText(r: Reservation) {
    return STATUS_TEXT[r.status];
  }

  protected back() {
    this.error.set(null);
    const s = this.step();
    if (s === 'datos') this.step.set('mesa');
    else if (s === 'mesa') this.step.set('cuando');
    else this.goHome();
  }

  protected goHome() {
    this.close();
    this.home.emit();
  }
}
