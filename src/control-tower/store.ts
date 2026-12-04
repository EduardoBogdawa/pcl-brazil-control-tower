import { supabase } from '@/lib/supabase';

export interface Category {
  id: string;
  name: string;
  label: string;
  section: string;
  description: string;
  color: string;
  position: number;
  show_on_overview: boolean;
}

export interface Panel {
  id: string;
  name: string;
  category: string;
  [key: string]: unknown;
}

export interface Task {
  id: string;
  name: string;
  owner: string;
  period: 'Semanal' | 'Mensal';
  day: string;
  time?: string | null;
}

const CATEGORY_COLUMNS = 'id, name, label, section, description, color, position, show_on_overview';
const TASK_COLUMNS = 'id, name, owner, period, day, time';

// Deletions only stamp deleted_at, so removed items stay recoverable.
const deletedNow = () => ({ deleted_at: new Date().toISOString() });

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('ct_categories')
    .select(CATEGORY_COLUMNS)
    .is('deleted_at', null)
    .order('position', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createCategory(input: Omit<Category, 'id' | 'position' | 'show_on_overview'>, position: number): Promise<Category> {
  const { data, error } = await supabase
    .from('ct_categories')
    .insert({ ...input, position, show_on_overview: true })
    .select(CATEGORY_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Categoria não foi criada.');
  return data;
}

export async function deleteCategory(id: string): Promise<void> {
  const { error } = await supabase.from('ct_categories').update(deletedNow()).eq('id', id);
  if (error) throw error;
}

// Returns null when the shared table has never been filled (no rows at all, deleted or not).
export async function fetchPanels(): Promise<Panel[] | null> {
  const { data, error } = await supabase.from('ct_panels').select('id, data, created_at, deleted_at');
  if (error) throw error;
  if (!data || !data.length) return null;
  return data
    .filter((row) => !row.deleted_at && row.data && typeof row.data === 'object')
    .map((row) => ({ ...(row.data as Panel), id: row.id, createdAt: row.created_at }));
}

function toRow(panel: Panel) {
  // createdAt mirrors the row's own column, so it is kept out of the stored panel data.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { createdAt, ...data } = panel;
  return { id: panel.id, category: panel.category, data, updated_at: new Date().toISOString() };
}

export async function savePanel(panel: Panel): Promise<void> {
  const { error } = await supabase.from('ct_panels').upsert(toRow(panel));
  if (error) throw error;
}

export async function deletePanel(id: string): Promise<void> {
  const { error } = await supabase.from('ct_panels').update(deletedNow()).eq('id', id);
  if (error) throw error;
}

// Several visitors may open the app before the first seed finishes; existing rows are left untouched.
export async function seedPanels(panels: Panel[]): Promise<void> {
  const { error } = await supabase
    .from('ct_panels')
    .upsert(panels.map(toRow), { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function fetchTasks(): Promise<Task[] | null> {
  const { data, error } = await supabase.from('ct_tasks').select(`${TASK_COLUMNS}, deleted_at`);
  if (error) throw error;
  if (!data || !data.length) return null;
  return data
    .filter((t) => !t.deleted_at)
    .map((t) => ({ id: t.id, name: t.name, owner: t.owner, period: t.period, day: t.day, time: t.time }));
}

export async function createTasks(tasks: Omit<Task, 'id'>[]): Promise<Task[]> {
  const { data, error } = await supabase.from('ct_tasks').insert(tasks).select(TASK_COLUMNS);
  if (error) throw error;
  return (data ?? []) as Task[];
}

export async function updateTask(id: string, changes: Omit<Task, 'id'>): Promise<Task> {
  const { data, error } = await supabase
    .from('ct_tasks')
    .update(changes)
    .eq('id', id)
    .is('deleted_at', null)
    .select(TASK_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Atividade não encontrada.');
  return data as Task;
}

export async function deleteTask(id: string): Promise<void> {
  const { error } = await supabase.from('ct_tasks').update(deletedNow()).eq('id', id);
  if (error) throw error;
}

export type Recurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  start_date: string;
  start_time: string | null;
  end_time: string | null;
  owners: string[];
  participants: string[];
  recurrence: Recurrence;
  recurrence_until: string | null;
  color: string;
}

const EVENT_COLUMNS = 'id, title, description, start_date, start_time, end_time, owners, participants, recurrence, recurrence_until, color';

export async function fetchEvents(): Promise<CalendarEvent[]> {
  const { data, error } = await supabase
    .from('ct_events')
    .select(EVENT_COLUMNS)
    .is('deleted_at', null)
    .order('start_date', { ascending: true });
  if (error) throw error;
  return (data ?? []) as CalendarEvent[];
}

export async function saveEvent(input: Omit<CalendarEvent, 'id'>, id?: string): Promise<CalendarEvent> {
  const query = id
    ? supabase.from('ct_events').update({ ...input, updated_at: new Date().toISOString() }).eq('id', id)
    : supabase.from('ct_events').insert(input);
  const { data, error } = await query.select(EVENT_COLUMNS).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Evento não foi salvo.');
  return data as CalendarEvent;
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from('ct_events').update(deletedNow()).eq('id', id);
  if (error) throw error;
}

export interface AgendaItem {
  id: string;
  weekday: number;
  title: string;
  position: number;
}

const AGENDA_COLUMNS = 'id, weekday, title, position';

export async function fetchAgenda(): Promise<AgendaItem[]> {
  const { data, error } = await supabase
    .from('ct_agenda_items')
    .select(AGENDA_COLUMNS)
    .is('deleted_at', null)
    .order('weekday', { ascending: true })
    .order('position', { ascending: true });
  if (error) throw error;
  return (data ?? []) as AgendaItem[];
}

export async function addAgendaItem(input: Omit<AgendaItem, 'id'>): Promise<AgendaItem> {
  const { data, error } = await supabase.from('ct_agenda_items').insert(input).select(AGENDA_COLUMNS).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Item da agenda não foi salvo.');
  return data as AgendaItem;
}

export async function removeAgendaItem(id: string): Promise<void> {
  const { error } = await supabase.from('ct_agenda_items').update(deletedNow()).eq('id', id);
  if (error) throw error;
}

export interface PanelStat {
  panel_id: string;
  open_count: number;
  last_opened_at: string;
}

export async function fetchPanelStats(): Promise<PanelStat[]> {
  const { data, error } = await supabase
    .from('ct_panel_stats')
    .select('panel_id, open_count, last_opened_at')
    .order('open_count', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as PanelStat[];
}

export async function trackOpen(panelId: string): Promise<void> {
  const { error } = await supabase.rpc('ct_track_open', { p_panel_id: panelId });
  if (error) throw error;
}

export interface UsageReport {
  months: number;
  start: string;
  today: string;
  since: string | null;
  panels: { panel_id: string; cur: number | null; prev: number | null }[];
  monthly: { month: string; count: number }[];
}

export async function fetchUsageReport(months: number): Promise<UsageReport> {
  const { data, error } = await supabase.rpc('ct_usage_report_monthly', { p_months: months });
  if (error) throw error;
  if (!data || typeof data !== 'object' || !Array.isArray(data.panels) || !Array.isArray(data.monthly)) {
    throw new Error('Relatório de uso inválido.');
  }
  return data as UsageReport;
}

export interface Attachment {
  name: string;
  path: string;
  size: number;
  uploadedAt: string;
}

const ATTACHMENT_BUCKET = 'panel-attachments';
export const ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;

// Browsers often report an empty or generic type for Office files, so the type is derived from the extension.
export const ATTACHMENT_TYPES: Record<string, string> = {
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppsx: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  csv: 'text/csv',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

export function attachmentExt(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : '';
}

export async function uploadAttachment(panelId: string, file: File): Promise<Attachment> {
  const type = ATTACHMENT_TYPES[attachmentExt(file.name)];
  if (!type) throw new Error('unsupported-type');
  if (file.size > ATTACHMENT_MAX_BYTES) throw new Error('too-large');
  const safeName = file.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').slice(-80);
  const path = `${panelId.replace(/[^\w-]+/g, '_')}/${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabase.storage.from(ATTACHMENT_BUCKET).upload(path, file, { contentType: type, upsert: false });
  if (error) throw error;
  return { name: file.name.slice(0, 160), path, size: file.size, uploadedAt: new Date().toISOString() };
}

export function attachmentUrl(path: string, name: string): string {
  return supabase.storage.from(ATTACHMENT_BUCKET).getPublicUrl(path, { download: name }).data.publicUrl;
}

export type AnnouncementTone = 'info' | 'warning' | 'critical';

export interface Announcement {
  id: string;
  message: string;
  tone: AnnouncementTone;
  expires_at: string;
  created_at: string;
}

const ANNOUNCEMENT_COLUMNS = 'id, message, tone, expires_at, created_at';

export async function fetchAnnouncements(): Promise<Announcement[]> {
  const { data, error } = await supabase
    .from('ct_announcements')
    .select(ANNOUNCEMENT_COLUMNS)
    .is('deleted_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Announcement[];
}

export async function createAnnouncement(input: Pick<Announcement, 'message' | 'tone' | 'expires_at'>): Promise<Announcement> {
  const { data, error } = await supabase.from('ct_announcements').insert(input).select(ANNOUNCEMENT_COLUMNS).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Aviso não foi publicado.');
  return data as Announcement;
}

export async function removeAnnouncement(id: string): Promise<void> {
  const { error } = await supabase.from('ct_announcements').update(deletedNow()).eq('id', id);
  if (error) throw error;
}

export interface LinkHealth {
  url: string;
  status: number | null;
  state: 'ok' | 'down' | 'unreachable';
  ever_ok: boolean;
  checked_at: string;
}

export async function fetchLinkHealth(): Promise<LinkHealth[]> {
  const { data, error } = await supabase.from('ct_link_health').select('url, status, state, ever_ok, checked_at');
  if (error) throw error;
  return (data ?? []) as LinkHealth[];
}

// The server skips the run when the last check is less than a day old, so calling this on every load is cheap.
export async function runLinkCheck(): Promise<void> {
  const { error } = await supabase.functions.invoke('link-health', { method: 'POST' });
  if (error) throw error;
}

export interface Rate {
  code: string;
  source: string;
  buy: number;
  sell: number;
  date: string;
  changePct: number | null;
}

export async function fetchRates(): Promise<Rate[]> {
  const { data, error } = await supabase.functions.invoke('ptax', { method: 'POST' });
  if (error) throw error;
  if (!data || !Array.isArray(data.rates)) throw new Error('Cotações inválidas.');
  return data.rates as Rate[];
}

export interface DieselPrice {
  scope: string;
  product: string;
  price: number;
  stations: number;
  prev: number | null;
  changePct: number | null;
}

export interface DieselWeek {
  week: { start: string; end: string };
  items: DieselPrice[];
}

export async function fetchDiesel(): Promise<DieselWeek> {
  const { data, error } = await supabase.functions.invoke('diesel-anp', { method: 'POST' });
  if (error) throw error;
  if (!data || !Array.isArray(data.items) || !data.week) throw new Error('Preço do diesel inválido.');
  return { week: data.week, items: data.items as DieselPrice[] };
}

export type TrashKind = 'panel' | 'task' | 'event' | 'category';

export interface TrashItem {
  kind: TrashKind;
  id: string;
  title: string;
  detail: string;
  deleted_at: string;
}

const TRASH_TABLE: Record<TrashKind, string> = {
  panel: 'ct_panels',
  task: 'ct_tasks',
  event: 'ct_events',
  category: 'ct_categories',
};

export const TRASH_DAYS = 30;

export async function fetchTrash(): Promise<TrashItem[]> {
  const since = new Date(Date.now() - TRASH_DAYS * 86400000).toISOString();
  const [panels, tasks, events, cats] = await Promise.all([
    supabase.from('ct_panels').select('id, category, data, deleted_at').gte('deleted_at', since),
    supabase.from('ct_tasks').select('id, name, owner, deleted_at').gte('deleted_at', since),
    supabase.from('ct_events').select('id, title, start_date, deleted_at').gte('deleted_at', since),
    supabase.from('ct_categories').select('id, label, deleted_at').gte('deleted_at', since),
  ]);
  const failed = [panels, tasks, events, cats].find((r) => r.error);
  if (failed?.error) throw failed.error;
  const items: TrashItem[] = [
    ...(panels.data ?? []).map((r) => ({
      kind: 'panel' as const, id: r.id, deleted_at: r.deleted_at,
      title: String((r.data as Panel | null)?.name ?? r.id), detail: r.category,
    })),
    ...(tasks.data ?? []).map((r) => ({ kind: 'task' as const, id: r.id, title: r.name, detail: r.owner, deleted_at: r.deleted_at })),
    ...(events.data ?? []).map((r) => ({ kind: 'event' as const, id: r.id, title: r.title, detail: r.start_date, deleted_at: r.deleted_at })),
    ...(cats.data ?? []).map((r) => ({ kind: 'category' as const, id: r.id, title: r.label, detail: '', deleted_at: r.deleted_at })),
  ];
  return items.sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));
}

export async function restoreItem(kind: TrashKind, id: string): Promise<void> {
  const { error } = await supabase.from(TRASH_TABLE[kind]).update({ deleted_at: null }).eq('id', id);
  if (error) throw error;
}
