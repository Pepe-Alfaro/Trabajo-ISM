import { convertFormDataAsync } from 'expo/src/winter/fetch/convertFormData';

import { fakeApi } from '@/testing/fakeApi';

import { uploadAvatar } from '../api';

jest.mock('expo-file-system', () => ({
  File: class {
    name: string;
    type = 'image/jpeg';
    constructor(uri: string) {
      this.name = uri.split('/').pop() ?? '';
    }
    async bytes() {
      return new Uint8Array([0xff, 0xd8, 0xff]);
    }
  },
}));

const { installFormDataPatch } = jest.requireActual<typeof import('expo/src/winter/FormData')>(
  'expo/src/winter/FormData',
);

class ReactNativeFormData {
  _parts: unknown[] = [];
}

globalThis.FormData = installFormDataPatch(
  ReactNativeFormData as unknown as typeof FormData,
) as unknown as typeof FormData;

it('manda los bytes de la foto en un formato que acepta el fetch de Expo', async () => {
  const api = fakeApi({ 'PUT /users/me/avatar': { body: { id: 'u1' } } });
  await uploadAvatar('file:///cache/foto.jpg');
  const { body } = await convertFormDataAsync(api.requests[0].body as FormData, 'x');
  const text = String.fromCharCode(...body);
  expect(text).toContain('name="file"; filename="foto.jpg"');
  expect(text).toContain('content-type: image/jpeg');
  expect(text).toContain('\xff\xd8\xff');
});
