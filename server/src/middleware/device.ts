import type { NextFunction, Request, Response } from 'express'
import { Device } from '../models/Device'
import { AppError } from '../utils/AppError'

/** Guard calls must come from the guard's bound phone (header X-Device-Uid). */
export function requireBoundDevice(req: Request, _res: Response, next: NextFunction): void {
  const uid = req.header('x-device-uid')
  if (!uid) return next(AppError.forbidden('Use the Guard Patrol phone app', 'DEVICE_REQUIRED'))
  Device.findOne({ userId: req.user!.id, active: true }, { deviceUid: 1 }).lean()
    .then((d) => next(d && d.deviceUid === uid ? undefined : AppError.forbidden('This phone is not registered for you. Ask your supervisor to allow a new phone.', 'DEVICE_NOT_ALLOWED')))
    .catch(next)
}
