import type { NearbyUser, TrainingRequestItem } from './types';

export const INITIAL_MOCK_NEARBY: NearbyUser[] = [
  {
    user_id: '00000000-0000-4000-8000-000000000101',
    username: 'marcos_r',
    distance_label: '< 50 m',
    muscle_group: { id: 1, name: 'Pecho' },
    accepts_requests: true,
    request_status: null,
  },
  {
    user_id: '00000000-0000-4000-8000-000000000102',
    username: 'pepe_l',
    distance_label: '< 100 m',
    muscle_group: { id: 6, name: 'Cuádriceps' },
    accepts_requests: true,
    request_status: null,
  },
  {
    user_id: '00000000-0000-4000-8000-000000000103',
    username: 'elias_m',
    distance_label: '< 200 m',
    muscle_group: { id: 2, name: 'Espalda' },
    accepts_requests: false,
    request_status: null,
  },
];

export const INITIAL_MOCK_RECEIVED_REQUESTS: TrainingRequestItem[] = [
  {
    id: 'req-mock-1',
    from: {
      user_id: '00000000-0000-4000-8000-000000000104',
      username: 'carlos_c',
    },
    to: {
      user_id: '00000000-0000-4000-8000-000000000001',
      username: 'aitor_p',
    },
    message: '¿Hacemos unas series de press banca juntos?',
    status: 'pending',
    created_at: new Date().toISOString(),
    from_muscle_group: 'Pecho',
    distance_label: '< 50 m',
  },
];

export const INITIAL_MOCK_SENT_REQUESTS: TrainingRequestItem[] = [];
