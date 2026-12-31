// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { WelcomeCard } from './WelcomeCard';
import { useLabelStore } from '../../store/labelStore';

afterEach(cleanup);

function renderCard(overrides: Partial<Parameters<typeof WelcomeCard>[0]> = {}) {
  const handlers = {
    onAi: vi.fn(),
    onOpenTemplates: vi.fn(),
    onOpenFile: vi.fn(),
    onImportZpl: vi.fn(),
    onOpenPrintTarget: vi.fn(),
    onOpenPrinterSetup: vi.fn(),
    onOpenShortcuts: vi.fn(),
    ...overrides,
  };
  render(<WelcomeCard {...handlers} />);
  return handlers;
}

describe('WelcomeCard', () => {
  beforeEach(() => {
    useLabelStore.setState({ welcomeDismissed: false, locale: 'zh-hans' });
  });

  it('offers an entry point per starting point', () => {
    renderCard();
    expect(screen.getByText('AI 生成标签')).toBeDefined();
    expect(screen.getByText('浏览模板')).toBeDefined();
    expect(screen.getByText('打开设计文件')).toBeDefined();
    expect(screen.getByText('导入 ZPL')).toBeDefined();
    expect(screen.getByText('连接打印机')).toBeDefined();
    expect(screen.getByText('快捷键')).toBeDefined();
  });

  it('leads with the printer setup entry and routes it', () => {
    const h = renderCard();
    expect(screen.getByText('先配置打印机并打印测试页')).toBeDefined();
    fireEvent.click(screen.getByText('先配置打印机并打印测试页'));
    expect(h.onOpenPrinterSetup).toHaveBeenCalledTimes(1);
    expect(h.onOpenPrintTarget).not.toHaveBeenCalled();
  });

  it('routes each action to its handler', () => {
    const h = renderCard();
    fireEvent.click(screen.getByText('AI 生成标签'));
    expect(h.onAi).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('浏览模板'));
    expect(h.onOpenTemplates).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('连接打印机'));
    expect(h.onOpenPrintTarget).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('快捷键'));
    expect(h.onOpenShortcuts).toHaveBeenCalledTimes(1);
  });

  it('dismisses through the store so the choice survives a restart', () => {
    renderCard();
    fireEvent.click(screen.getByLabelText('不再显示'));
    expect(useLabelStore.getState().welcomeDismissed).toBe(true);
  });

  it('follows the locale', () => {
    useLabelStore.setState({ locale: 'en' });
    renderCard();
    expect(screen.getByText('Browse templates')).toBeDefined();
  });
});
