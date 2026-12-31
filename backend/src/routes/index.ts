import { Router } from 'express';
import { db } from '../config/db';
import { authRoutes } from './auth.routes';
import { eventsRoutes } from './events.routes';
import { locationsRoutes } from './locations.routes';
import { layersRoutes } from './layers.routes';
import { alertsRoutes } from './alerts.routes';
import { sidesRoutes } from './sides.route';
import { weaponsRoutes } from './weapons.routes';
import { countriesRoutes } from './countries.routes';
import { newsRoutes } from './news.routes';
import { mapImportRoutes } from './mapImport.routes';
import { iconsRoutes } from './icons.routes';
import { articlesRoutes } from './articles.routes';
import { historyRoutes } from './history.routes';
import { imagesRoutes } from './images.routes';
import { adsRoutes } from './ads.routes';
import { orbatRoutes } from './orbat.routes';
import { firesRoutes } from './fires.routes';
import { usersRoutes } from './users.routes';
import { communityRoutes } from './community.routes';
import { settingsRoutes } from './settings.routes';
import { warsRoutes } from './wars.route';

export const routes = Router();

routes.get('/health', async (_req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', db: 'ok' });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'down' });
  }
});

routes.use('/auth', authRoutes);
routes.use('/events', eventsRoutes);
routes.use('/locations', locationsRoutes);
routes.use('/layers', layersRoutes);
routes.use('/alerts', alertsRoutes);
routes.use('/sides', sidesRoutes);
routes.use('/weapons', weaponsRoutes);
routes.use('/countries', countriesRoutes);
routes.use('/news', newsRoutes);
routes.use('/map-import', mapImportRoutes);
routes.use('/icons', iconsRoutes);
routes.use('/articles', articlesRoutes);
routes.use('/history', historyRoutes);
routes.use('/images', imagesRoutes); // the pictures of articles, history stories and event cards
routes.use('/ads', adsRoutes); // ad units and where they show on the site
routes.use('/orbat', orbatRoutes); // military units (order of battle) of each side
routes.use('/fires', firesRoutes); // fires on land seen by satellite (NASA FIRMS)
routes.use('/users', usersRoutes); // the team's accounts and roles (admins only)
routes.use('/community', communityRoutes); // map makers: accounts, their maps, the gallery
routes.use('/settings', settingsRoutes); // the site's settings, e.g. email (admins only)
routes.use('/wars', warsRoutes); // War Room: a special page for one war, its developments and events