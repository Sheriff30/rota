import { screen, waitFor, within } from '@testing-library/angular';
import axe from 'axe-core';

import { BusyError, type OwnPage, RotaApi, type Shift, type ShiftDetails, TakenError } from '@/core/rota.api';
import { addDays, mondayOf, toDay } from '@/core/week';
import { LINA, renderApp } from '@testing/render-app';

const TODAY = toDay(new Date());
const MONDAY = mondayOf(TODAY);
const OMAR = { id: 'p1', name: 'Omar', role: 'Oven', hours: 6, token: 'secret' };
const fakeApi = () => {
  let shifts: Shift[] = [
    { id: 's1', personId: 'p1', role: 'Oven', day: MONDAY, starts: 240, ends: 720, isPublished: true },
  ];
  return {
    people: vi.fn(async () => [OMAR]),
    leave: vi.fn(async () => [
      {
        id: 'l1',
        firstDay: addDays(MONDAY, 2),
        lastDay: addDays(MONDAY, 2),
        reason: '',
        status: 'granted' as const,
        person: OMAR,
      },
    ]),
    shifts: vi.fn(async (monday: string) => (monday === MONDAY ? shifts : [])),
    addShift: vi.fn(async (details: ShiftDetails) => {
      shifts = [...shifts, { ...details, id: 's2', isPublished: false }];
    }),
    publish: vi.fn(async () => {
      shifts = shifts.map((shift) => ({ ...shift, isPublished: true }));
    }),
    copyWeek: vi.fn(async () => 3),
    own: vi.fn(async (): Promise<OwnPage | null> => ({
      ...OMAR,
      shifts: [{ id: 's1', day: TODAY, starts: 1320, ends: 1800 }],
      open: [{ id: 's9', day: addDays(TODAY, 1), starts: 480, ends: 600 }],
      leave: [],
    })),
    take: vi.fn(async () => undefined),
  };
};
const open = (path: string, api = fakeApi()) =>
  renderApp(path, { user: LINA, providers: [{ provide: RotaApi, useValue: api }] });

describe('the week', () => {
  it('takes a new shift, says why when it can’t be, and publishes it', async () => {
    const api = fakeApi();
    const { person, container } = await open('/app', api);
    const row = within(await screen.findByRole('row', { name: /Omar/ }));
    expect(row.getByRole('button', { name: '04:00 to 12:00, Oven' })).toBeTruthy();
    expect(row.getByText('Day off')).toBeTruthy();
    const { violations } = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);

    await person.click(row.getAllByRole('button', { name: /^New shift, Omar/ })[1] ?? container);
    const dialog = within(await screen.findByRole('dialog', { name: 'New shift' }));
    api.addShift.mockRejectedValueOnce(new BusyError());
    await person.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await dialog.findByText('They already work then.')).toBeTruthy();
    await person.selectOptions(dialog.getByLabelText(/^Who/), '');
    await person.click(dialog.getByRole('button', { name: 'Save' }));
    await person.click(await screen.findByRole('button', { name: 'Publish 1 shift' }));
    expect(api.addShift).toHaveBeenLastCalledWith({
      personId: null,
      role: 'Oven',
      day: addDays(MONDAY, 1),
      starts: 540,
      ends: 1020,
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Publish/ })).toBeNull());
  });

  it('starts an empty one from the week before', async () => {
    const api = fakeApi();
    const { person, router } = await open('/app', api);
    await person.click(await screen.findByRole('button', { name: 'The week after' }));
    expect(router.url).toBe(`/app?week=${addDays(MONDAY, 7)}`);
    await person.click(await screen.findByRole('button', { name: 'Copy last week' }));
    expect(api.copyWeek).toHaveBeenCalledWith(addDays(MONDAY, 7));
    expect(await screen.findByText('3 shifts copied.')).toBeTruthy();
  });
});

describe('a person’s own page', () => {
  it('has the next shift, and takes an open one if nobody was quicker', async () => {
    const api = fakeApi();
    const { person } = await open('/me/secret', api);
    expect(await screen.findByText('22:00–06:00')).toBeTruthy();
    api.take.mockRejectedValueOnce(new TakenError());
    await person.click(screen.getByRole('button', { name: 'I’ll take it' }));
    expect(await screen.findByText('Someone else was quicker.')).toBeTruthy();
    await person.click(screen.getByRole('button', { name: 'I’ll take it' }));
    expect(await screen.findByText('It’s yours.')).toBeTruthy();
  });
});
