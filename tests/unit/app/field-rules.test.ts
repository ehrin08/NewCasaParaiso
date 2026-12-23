import { describe, expect, it } from 'vitest';
import { afterBlur, afterChange } from '../../../src/app/field-rules.ts';
import { validateSignUpForm } from '../../../src/auth/validation.ts';

const empty = { name: '', email: '', phone: '', password: '', confirmPassword: '' };

describe('leaving a field', () => {
  it('shows nothing for an untouched empty field, or one with only spaces', () => {
    expect(afterBlur({}, empty, 'email', validateSignUpForm)).toEqual({});
    expect(afterBlur({}, { ...empty, name: '   ' }, 'name', validateSignUpForm)).toEqual({});
  });

  it('checks that field alone when it has a value', () => {
    expect(afterBlur({}, { ...empty, email: 'ana@' }, 'email', validateSignUpForm)).toEqual({
      email: 'Enter a valid email address.',
    });
  });

  it('checks a password of spaces, because passwords are not trimmed', () => {
    expect(afterBlur({}, { ...empty, password: '   ' }, 'password', validateSignUpForm)).toEqual({
      password: 'Use at least 8 characters.',
    });
  });
});

describe('leaving a field the server refused', () => {
  it('keeps the message until the value changes, so nothing moves under the pointer', () => {
    const errors = { password: 'This password is not accepted. Choose a different one.' };
    const values = { ...empty, password: 'long-enough-1' };
    expect(afterBlur(errors, values, 'password', validateSignUpForm)).toEqual(errors);
  });
});

describe('typing after an error', () => {
  it('keeps the message while still wrong and removes it once valid', () => {
    const errors = { email: 'Enter a valid email address.' };
    expect(afterChange(errors, { ...empty, email: 'ana@x' }, validateSignUpForm)).toEqual(errors);
    expect(afterChange(errors, { ...empty, email: 'ana@x.co' }, validateSignUpForm)).toEqual({});
  });

  it('adds no message to a field that had none', () => {
    expect(afterChange({}, { ...empty, email: 'a' }, validateSignUpForm)).toEqual({});
  });

  it('clears "do not match" when the first password is changed to fit', () => {
    const errors = { confirmPassword: 'The passwords do not match.' };
    const values = { ...empty, password: 'longenough', confirmPassword: 'longenough' };
    expect(afterChange(errors, values, validateSignUpForm)).toEqual({});
  });
});
