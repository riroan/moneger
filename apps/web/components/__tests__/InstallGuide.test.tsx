import { fireEvent, render, screen } from '@testing-library/react';
import InstallGuide from '@/components/settings/InstallGuide';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

function on(userAgent: string, installed = false) {
  jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  window.matchMedia = jest.fn().mockReturnValue({ matches: installed, addEventListener: jest.fn(), removeEventListener: jest.fn() });
  return render(<InstallGuide />);
}

describe('홈 화면에 추가 안내', () => {
  afterEach(() => jest.restoreAllMocks());

  it('iPhone 브라우저면 순서를 보여 준다', () => {
    on(IPHONE);
    fireEvent.click(screen.getByRole('button', { name: /홈 화면에 추가/ }));
    expect(screen.getByRole('dialog', { name: '홈 화면에 추가' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('이미 설치한 앱이나 PC에서는 없다', () => {
    expect(on(IPHONE, true).container).toBeEmptyDOMElement();
    expect(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140').container).toBeEmptyDOMElement();
  });
});
