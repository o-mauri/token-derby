import { EVENT_THEME, THEMES, isThemeId } from './themes';

describe('themes', () => {
  it('knows the Christmas theme', () => {
    expect(isThemeId('christmas')).toBe(true);
    expect(THEMES.find((t) => t.id === ('christmas' as string))?.label).toBe('Christmas');
  });

  it('runs the Christmas event', () => {
    expect(EVENT_THEME).toEqual({ id: 'christmas', tag: '2026-12-christmas' });
  });
});
