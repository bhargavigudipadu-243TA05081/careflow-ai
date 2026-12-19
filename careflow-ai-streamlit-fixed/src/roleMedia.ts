import type { UserRole } from './types';

export interface RoleMediaConfig {
  bgUrl: string;
  alt: string;
  backdropScrim: string;
  heroScrim: string;
}

export const ROLE_MEDIA: Record<UserRole, RoleMediaConfig> = {
  patient: {
    bgUrl: '/src/assets/images/role_bg_patient_1797695453353.jpg',
    alt: 'Modern hospital patient recovery lounge at twilight',
    backdropScrim:
      'bg-gradient-to-br from-[#050b14]/72 via-[#071526]/62 to-[#050b14]/82',
    heroScrim:
      'bg-gradient-to-r from-[#060f1c]/90 via-[#071324]/68 to-[#060f1c]/20',
  },
  doctor: {
    bgUrl: '/src/assets/images/role_bg_doctor_1797695452732.jpg',
    alt: 'Modern hospital cardiology consultation suite and diagnostic workstation',
    backdropScrim:
      'bg-gradient-to-br from-[#040a14]/74 via-[#061626]/62 to-[#040a14]/84',
    heroScrim:
      'bg-gradient-to-r from-[#050d1a]/92 via-[#061425]/70 to-[#050d1a]/22',
  },
  staff: {
    bgUrl: '/src/assets/images/role_bg_staff_1797695453999.jpg',
    alt: 'Modern hospital atrium and coordinated care operations corridor',
    backdropScrim:
      'bg-gradient-to-br from-[#040d14]/74 via-[#051a24]/62 to-[#040d14]/84',
    heroScrim:
      'bg-gradient-to-r from-[#050f18]/92 via-[#061923]/68 to-[#050f18]/20',
  },
  admin: {
    bgUrl: '/src/assets/images/role_bg_admin_1797695455383.jpg',
    alt: 'Hospital executive command center overlooking city skyline at dusk',
    backdropScrim:
      'bg-gradient-to-br from-[#050914]/74 via-[#0b1324]/62 to-[#050914]/84',
    heroScrim:
      'bg-gradient-to-r from-[#060a16]/92 via-[#0a1224]/70 to-[#060a16]/22',
  },
  caregiver: {
    bgUrl: '/src/assets/images/role_bg_caregiver_1797695453557.jpg',
    alt: 'Warm contemporary home recovery sanctuary beside twilight windows',
    backdropScrim:
      'bg-gradient-to-br from-[#070b12]/72 via-[#0d1620]/60 to-[#070b12]/82',
    heroScrim:
      'bg-gradient-to-r from-[#080d16]/90 via-[#0d1520]/68 to-[#080d16]/20',
  },
};
