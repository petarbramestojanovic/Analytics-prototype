import { useSession } from '@/features/session';
import { SLICE_DIMS, type SliceDim } from '../lib/benchmarks';

/** The cuts a benchmark can be taken along, for this seat. An agency's data is
 *  already only its own bookings, so "by account" would be a single bucket —
 *  it is left out rather than offered as a pointless choice. */
export function useSliceDims(): SliceDim[] {
  const { seatCategory } = useSession();
  return seatCategory === 'account' ? SLICE_DIMS.filter((d) => d !== 'account') : SLICE_DIMS;
}
