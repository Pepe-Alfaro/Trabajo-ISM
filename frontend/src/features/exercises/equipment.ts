export const EQUIPMENT = [
  'peso corporal',
  'barra',
  'mancuerna',
  'peso libre',
  'polea',
  'máquina',
  'multipower',
  'barra Z',
  'kettlebell',
  'disco',
  'banda elástica',
  'anillas',
  'TRX',
  'balón medicinal',
];

export const BODYWEIGHT_EQUIPMENT = ['peso corporal', 'anillas', 'TRX'];

export const equipmentLabel = (equipment: string) =>
  equipment.charAt(0).toUpperCase() + equipment.slice(1);
