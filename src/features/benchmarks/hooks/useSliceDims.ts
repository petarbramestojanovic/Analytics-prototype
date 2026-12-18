import { useSession } from '@/features/session';
import { SLICE_DIMS, type SliceDim } from '../lib/benchmarks';

/** The cuts a benchmark can be taken along, for this seat. A seat's data is
 *  already only its own, so a cut that could only ever hold itself is left
 *  out rather than offered as a pointless choice: an agency only ever has one
 *  account, a client one company and — through its own bookings — nothing to
 *  split by account either. */
export function useSliceDims(): SliceDim[] {
  const { seatCategory } = useSession();
  if (seatCategory === 'account') return SLICE_DIMS.filter((d) => d !== 'account');
  if (seatCategory === 'client') return SLICE_DIMS.filter((d) => d !== 'account' && d !== 'client');
  return SLICE_DIMS;
}
