import { avatarText } from '../avatar';

it('닉네임, 없으면 이메일의 첫 글자. 이모지도 온전히', () => {
  expect(avatarText('리로안', 'a@b.c')).toBe('리');
  expect(avatarText('🐶멍멍')).toBe('🐶');
  expect(avatarText('', 'a@b.c')).toBe('a');
  expect(avatarText(null, null)).toBe('?');
});
