import { inject, Service } from '@angular/core';

import type { Database } from '@/types/database.types';

import { SUPABASE } from './supabase';
import { addDays, toDay } from './week';

type Tables = Database['rota']['Tables'];

export type PersonDetails = Pick<Tables['people']['Row'], 'name' | 'role' | 'hours'>;
export type Person = PersonDetails & { id: string; token: string };
export type ShiftDetails = { personId: string | null; role: string; day: string; starts: number; ends: number };
export type Shift = ShiftDetails & { id: string; isPublished: boolean };
export type LeaveStatus = 'asked' | 'granted' | 'refused';
export type TimeOff = { id: string; firstDay: string; lastDay: string; reason: string; status: LeaveStatus };
export type TimeOffOf = TimeOff & { person: { id: string; name: string } };
export type OwnShift = Pick<Shift, 'id' | 'day' | 'starts' | 'ends'>;
export type OwnPage = PersonDetails & { shifts: OwnShift[]; open: OwnShift[]; leave: TimeOff[] };

/** They work then already. */
export class BusyError extends Error {
  override name = 'BusyError';
}
/** They have that day off. */
export class AwayError extends Error {
  override name = 'AwayError';
}
/** Somebody else was quicker. */
export class TakenError extends Error {
  override name = 'TakenError';
}

const explained = (error: Error & { code?: string }): Error => {
  if (error.code === '23P01') return new BusyError();
  if (error.code === '55000') return new AwayError();
  return error.code === 'P0002' ? new TakenError() : error;
};
const toRow = ({ personId, ...shift }: ShiftDetails) => ({ ...shift, person_id: personId });

@Service()
export class RotaApi {
  private readonly supabase = inject(SUPABASE);

  async people(): Promise<Person[]> {
    const client = await this.supabase();
    const { data, error } = await client
      .from('people')
      .select('id, name, role, hours, token')
      .order('created_at')
      .order('id');
    if (error) throw error;
    return data;
  }

  async savePerson(id: string | null, details: PersonDetails): Promise<void> {
    const client = await this.supabase();
    const { error } = await (id
      ? client.from('people').update(details).eq('id', id)
      : client.from('people').insert(details));
    if (error) throw error;
  }

  /** Their shifts are open again. */
  async removePerson(id: string): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.from('people').delete().eq('id', id);
    if (error) throw error;
  }

  async shifts(monday: string): Promise<Shift[]> {
    const client = await this.supabase();
    const { data, error } = await client
      .from('shifts')
      .select('id, person_id, role, day, starts, ends, is_published')
      .gte('day', monday)
      .lt('day', addDays(monday, 7))
      .order('starts')
      .order('id');
    if (error) throw error;
    return data.map(({ person_id: personId, is_published: isPublished, ...shift }) => ({
      ...shift,
      personId,
      isPublished,
    }));
  }

  async addShift(details: ShiftDetails): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.from('shifts').insert(toRow(details));
    if (error) throw explained(error);
  }

  async changeShift(id: string, details: ShiftDetails): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.from('shifts').update(toRow(details)).eq('id', id);
    if (error) throw explained(error);
  }

  async removeShift(id: string): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.from('shifts').delete().eq('id', id);
    if (error) throw error;
  }

  async publish(monday: string): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.rpc('publish_week', { monday });
    if (error) throw error;
  }

  /** How many shifts there were to copy. */
  async copyWeek(monday: string): Promise<number> {
    const client = await this.supabase();
    const { data, error } = await client.rpc('copy_week', { monday });
    if (error) throw error;
    return data;
  }

  /** The ones to answer first. */
  async leave(): Promise<TimeOffOf[]> {
    const client = await this.supabase();
    const { data, error } = await client
      .from('leave')
      .select('id, first_day, last_day, reason, status, person:people (id, name)')
      .gte('last_day', addDays(toDay(new Date()), -30))
      .order('status')
      .order('first_day')
      .order('id');
    if (error) throw error;
    return data.map(({ first_day: firstDay, last_day: lastDay, ...leave }) => ({ ...leave, firstDay, lastDay }));
  }

  async answer(id: string, status: Exclude<LeaveStatus, 'asked'>): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.from('leave').update({ status }).eq('id', id);
    if (error) throw error;
  }

  // From here on, for whoever has a person's own link.

  async own(token: string): Promise<OwnPage | null> {
    const client = await this.supabase();
    const { data, error } = await client.rpc('my_page', { token, today: toDay(new Date()) });
    if (error) throw error;
    return data as unknown as OwnPage | null;
  }

  async take(token: string, shift: string): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.rpc('take_shift', { token, shift });
    if (error) throw explained(error);
  }

  async askLeave(
    token: string,
    { firstDay, lastDay, reason }: Pick<TimeOff, 'firstDay' | 'lastDay' | 'reason'>,
  ): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.rpc('ask_leave', { token, first_day: firstDay, last_day: lastDay, reason });
    if (error) throw error;
  }
}
