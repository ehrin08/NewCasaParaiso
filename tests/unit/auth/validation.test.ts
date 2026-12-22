import { describe, expect, test } from 'vitest';
import {
  normalizeEmail,
  validateConfirmPassword,
  validateEmail,
  validateName,
  validateNewPassword,
  validatePhone,
  validateResetForm,
  validateSignInForm,
  validateSignInPassword,
  validateSignUpForm,
} from '../../../src/auth/validation.ts';

test('email is trimmed and lower-cased', () => {
  expect(normalizeEmail('  Ana@Example.COM ')).toBe('ana@example.com');
});

describe('name', () => {
  test.each(['', '   '])('%j is empty', (value) => {
    expect(validateName(value)).toBe('Enter your name.');
  });
  test('255 characters are allowed, 256 are not, after trimming', () => {
    expect(validateName(` ${'a'.repeat(255)} `)).toBeNull();
    expect(validateName('a'.repeat(256))).toBe('Use 255 characters or fewer.');
  });
});

describe('email', () => {
  test('empty', () => expect(validateEmail('  ')).toBe('Enter your email.'));
  test.each(['ana', 'ana@', '@example.com', 'ana@example', 'a na@example.com', 'a@b@c.com'])(
    '%s is not an email',
    (value) => expect(validateEmail(value)).toBe('Enter a valid email address.'),
  );
  test('spaces around a good address are fine', () => {
    expect(validateEmail(' Ana@Example.com ')).toBeNull();
  });
});

describe('phone', () => {
  test('is optional', () => expect(validatePhone('')).toBeNull());
  test('30 allowed, 31 not', () => {
    expect(validatePhone('1'.repeat(30))).toBeNull();
    expect(validatePhone('1'.repeat(31))).toBe('Use 30 characters or fewer.');
  });
});

describe('new password', () => {
  test('empty', () => expect(validateNewPassword('')).toBe('Enter a password.'));
  test('under 8', () => expect(validateNewPassword('1234567')).toBe('Use at least 8 characters.'));
  test('8 is enough, spaces included', () => expect(validateNewPassword('        ')).toBeNull());
  test('72 bytes allowed, 73 not', () => {
    expect(validateNewPassword('a'.repeat(72))).toBeNull();
    expect(validateNewPassword('a'.repeat(73))).toBe('This password is too long. Use a shorter one.');
  });
  test('counts bytes, not characters', () => {
    expect(validateNewPassword('é'.repeat(36))).toBeNull();
    expect(validateNewPassword('é'.repeat(37))).toBe('This password is too long. Use a shorter one.');
  });
  test('confirmation', () => {
    expect(validateConfirmPassword('abcdefgh', '')).toBe('Enter the password again.');
    expect(validateConfirmPassword('abcdefgh', 'abcdefgH')).toBe('The passwords do not match.');
    expect(validateConfirmPassword('abcdefgh', 'abcdefgh')).toBeNull();
  });
});

test('sign-in password has no length rule', () => {
  expect(validateSignInPassword('')).toBe('Enter your password.');
  expect(validateSignInPassword('1')).toBeNull();
});

describe('whole forms give messages by field, in screen order', () => {
  test('sign up', () => {
    const errors = validateSignUpForm({
      name: '',
      email: 'x',
      phone: '',
      password: '',
      confirmPassword: '',
    });
    expect(Object.keys(errors)).toEqual(['name', 'email', 'password', 'confirmPassword']);
  });
  test('a good sign-up has no messages', () => {
    expect(
      validateSignUpForm({
        name: 'Ana',
        email: 'ana@example.com',
        phone: '',
        password: 'abcdefgh',
        confirmPassword: 'abcdefgh',
      }),
    ).toEqual({});
  });
  test('sign in and reset', () => {
    expect(validateSignInForm({ email: '', password: '' })).toEqual({
      email: 'Enter your email.',
      password: 'Enter your password.',
    });
    expect(validateResetForm({ password: 'abc', confirmPassword: 'abd' })).toEqual({
      password: 'Use at least 8 characters.',
      confirmPassword: 'The passwords do not match.',
    });
  });
});
