import type { NearbyUser } from './types';

export const INITIAL_MOCK_NEARBY: NearbyUser[] = [
  {
    user_id: 'u-mock-marcos',
    username: 'marcos_r',
    display_name: 'Marcos Ruiz',
    training: true,
    friend_relation: 'received',
    distance_label: '< 50 m',
    muscle_group: { id: 1, name: 'Pecho' },
    accepts_requests: true,
    request_status: null,
  },
  {
    user_id: 'u-mock-pepe',
    username: 'pepe_l',
    training: false,
    friend_relation: 'none',
    distance_label: '< 100 m',
    muscle_group: { id: 6, name: 'Cuádriceps' },
    accepts_requests: true,
    request_status: null,
  },
  {
    user_id: 'u-mock-elias',
    username: 'elias_m',
    display_name: 'Elías',
    training: true,
    friend_relation: 'none',
    distance_label: '< 200 m',
    muscle_group: { id: 2, name: 'Espalda' },
    accepts_requests: false,
    request_status: null,
  },
];
