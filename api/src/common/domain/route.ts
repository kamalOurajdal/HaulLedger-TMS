import { ErrorCode } from './error-code.js';
import { LoadStopType } from '../../modules/loads/loads.enums.js';
import { invariant } from './domain-error.js';

export function validateCommercialStops(
  stops: {
    type: LoadStopType;
    appointmentStart?: Date | null;
    appointmentEnd?: Date | null;
  }[],
) {
  invariant(
    stops.some((s) => s.type === LoadStopType.PICKUP) &&
      stops.some((s) => s.type === LoadStopType.DELIVERY),
    ErrorCode.INVALID_STOP_SEQUENCE,
    'A load requires at least one pickup and one delivery.',
    422,
  );
  invariant(
    stops[0]?.type !== LoadStopType.DELIVERY &&
      stops.at(-1)?.type !== LoadStopType.PICKUP,
    ErrorCode.INVALID_STOP_SEQUENCE,
    'Pickup must precede delivery.',
    422,
  );
  for (const stop of stops)
    invariant(
      !stop.appointmentStart ||
        !stop.appointmentEnd ||
        stop.appointmentStart <= stop.appointmentEnd,
      ErrorCode.VALIDATION_ERROR,
      'Appointment end must follow its start.',
      422,
    );
}
