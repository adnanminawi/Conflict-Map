import { Router } from 'express';
import {
  createDevelopment,
  createWar,
  deleteDevelopment,
  deleteWar,
  getActiveWars,
  getWarDay,
  getWarPage,
  listDevelopments,
  listWarEvents,
  listWars,
  setEventWar,
  setSituation,
  setWarEnded,
  updateDevelopment,
  updateWar,
} from '../controllers/wars.controller';
import { requireAdmin, requireEditor } from '../utils/requireAdmin';

export const warsRoutes = Router();

// Admin. These come first: "/active" and "/developments/…" must not be read as a war's address.
warsRoutes.get('/', requireEditor, listWars);
warsRoutes.post('/', requireAdmin, createWar); // starting, changing and ending a war: admins
warsRoutes.put('/event/:eventId', requireEditor, setEventWar); // the event editor's "War Room" choice
warsRoutes.put('/developments/:id', requireEditor, updateDevelopment);
warsRoutes.delete('/developments/:id', requireEditor, deleteDevelopment);
warsRoutes.get('/:id(\\d+)/developments', requireEditor, listDevelopments);
warsRoutes.post('/:id(\\d+)/developments', requireEditor, createDevelopment);
warsRoutes.get('/:id(\\d+)/events', requireEditor, listWarEvents);
warsRoutes.put('/:id(\\d+)/situation', requireEditor, setSituation);
warsRoutes.patch('/:id(\\d+)/ended', requireAdmin, setWarEnded);
warsRoutes.put('/:id(\\d+)', requireAdmin, updateWar);
warsRoutes.delete('/:id(\\d+)', requireAdmin, deleteWar);

// Public
warsRoutes.get('/active', getActiveWars); // the War Room button and the Major popup on the maps
warsRoutes.get('/:slug/day', getWarDay); // one day: its events and developments
warsRoutes.get('/:slug', getWarPage); // the War Room page