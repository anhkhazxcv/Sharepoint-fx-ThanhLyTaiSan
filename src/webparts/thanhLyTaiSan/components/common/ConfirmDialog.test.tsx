import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  let container: HTMLDivElement;
  const onDismiss = jest.fn();

  function render(isBlocking: boolean): void {
    act(() => {
      ReactDOM.render(
        <ConfirmDialog
          isOpen={true}
          title="Xóa đơn"
          titleId="dialog-title"
          isBlocking={isBlocking}
          onDismiss={onDismiss}
          secondaryAction={{ label: 'Hủy', onClick: onDismiss }}
          primaryAction={{ label: 'Xóa', onClick: jest.fn() }}
        >
          Nội dung
        </ConfirmDialog>,
        container
      );
    });
  }

  function pressEscape(): void {
    const dialog: Element = document.querySelector('[role="dialog"], [role="alertdialog"]') as Element;
    act(() => {
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true } as KeyboardEventInit));
    });
  }

  beforeEach(() => {
    onDismiss.mockReset();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
  });

  it('đóng bằng phím Esc', () => {
    render(false);
    pressEscape();
    expect(onDismiss).toHaveBeenCalled();
  });

  it('đang xử lý thì Esc không đóng được', () => {
    render(true);
    pressEscape();
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
