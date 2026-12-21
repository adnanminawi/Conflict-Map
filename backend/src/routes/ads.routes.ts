import { Router } from 'express';
import { createUnit, deleteUnit, getAllUnits, getEnabledUnits, setUnitEnabled, updateUnit } from '../controllers/ads.controller';
import { requireAdmin } from '../utils/requireAdmin';

export const adsRoutes = Router();

// '/admin' comes before '/:id', or "admin" would be read as an id
adsRoutes.get('/admin', requireAdmin, getAllUnits);
adsRoutes.post('/', requireAdmin, createUnit);
adsRoutes.put('/:id', requireAdmin, updateUnit);
adsRoutes.patch('/:id/enabled', requireAdmin, setUnitEnabled);
adsRoutes.delete('/:id', requireAdmin, deleteUnit);

// Public: the enabled units
adsRoutes.get('/', getEnabledUnits);
