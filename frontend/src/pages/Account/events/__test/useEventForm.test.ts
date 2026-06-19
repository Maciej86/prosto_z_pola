import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import '../../../../core/i18n'; // inicjuje i18n — useEventForm używa useTk → useTranslation
import { SCHEDULE_MAX, useEventForm } from '../useEventForm';

// useEventForm używa useNavigate (kontekst Routera) — owijamy hook w MemoryRouter.
const wrapper = ({ children }: { children: ReactNode }) => createElement(MemoryRouter, null, children);

describe('useEventForm', () => {
  it('startuje z jedną pustą pozycją i trybem godzinowym', () => {
    const { result } = renderHook(() => useEventForm(), { wrapper });
    expect(result.current.form.values.schedule).toHaveLength(1);
    expect(result.current.form.values.schedule[0]).toEqual({ time: '', text: '' });
    expect(result.current.form.values.scheduleMode).toBe('timed');
    expect(result.current.canAddScheduleItem).toBe(true);
  });

  it('dodaje pozycje do limitu i blokuje powyżej', () => {
    const { result } = renderHook(() => useEventForm(), { wrapper });
    for (let i = 1; i < SCHEDULE_MAX; i++) act(() => result.current.addScheduleItem());
    expect(result.current.form.values.schedule).toHaveLength(SCHEDULE_MAX);
    expect(result.current.canAddScheduleItem).toBe(false);
    act(() => result.current.addScheduleItem());
    expect(result.current.form.values.schedule).toHaveLength(SCHEDULE_MAX);
  });

  it('usuwa pozycję po indeksie', () => {
    const { result } = renderHook(() => useEventForm(), { wrapper });
    act(() => result.current.addScheduleItem());
    act(() => result.current.form.setFieldValue('schedule.1.text', 'B'));
    act(() => result.current.removeScheduleItem(0));
    expect(result.current.form.values.schedule).toHaveLength(1);
    expect(result.current.form.values.schedule[0].text).toBe('B');
  });

  it('przełączenie trybu zachowuje wpisane opisy', () => {
    const { result } = renderHook(() => useEventForm(), { wrapper });
    act(() => result.current.form.setFieldValue('schedule.0.text', 'Otwarcie'));
    act(() => result.current.setScheduleMode('loose'));
    expect(result.current.form.values.scheduleMode).toBe('loose');
    expect(result.current.form.values.schedule[0].text).toBe('Otwarcie');
  });
});
