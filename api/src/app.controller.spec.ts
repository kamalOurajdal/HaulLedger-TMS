import { AppController } from './app.controller.js';
describe('health', () => {
  it('returns a minimal public health response', () => {
    expect(new AppController().health()).toEqual({
      status: 'ok',
      service: 'haulledger-api',
    });
  });
});
