// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EmptyWorkspace } from './EmptyWorkspace';
import { useLabelStore } from '../../store/labelStore';

afterEach(cleanup);

function renderEmpty() {
  const handlers = {
    onNew: vi.fn(),
    onOpenFile: vi.fn(),
    onOpenTemplates: vi.fn(),
    onAi: vi.fn(),
  };
  render(<EmptyWorkspace {...handlers} />);
  return handlers;
}

describe('EmptyWorkspace', () => {
  beforeEach(() => {
    useLabelStore.setState({ locale: 'zh-hans', theme: 'light' });
  });

  it('offers new, open and template entry points', () => {
    renderEmpty();
    expect(screen.getByText('未打开标签')).toBeDefined();
    expect(screen.getByText('新建标签')).toBeDefined();
    expect(screen.getByText('打开设计文件')).toBeDefined();
    expect(screen.getByText('浏览模板')).toBeDefined();
    expect(screen.getByText('AI 生成标签')).toBeDefined();
  });

  it('routes each entry point to its handler', () => {
    const h = renderEmpty();
    fireEvent.click(screen.getByText('新建标签'));
    expect(h.onNew).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('打开设计文件'));
    expect(h.onOpenFile).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('浏览模板'));
    expect(h.onOpenTemplates).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('AI 生成标签'));
    expect(h.onAi).toHaveBeenCalledTimes(1);
  });

  it('follows the locale', () => {
    useLabelStore.setState({ locale: 'en' });
    renderEmpty();
    expect(screen.getByText('No label open')).toBeDefined();
  });
});
