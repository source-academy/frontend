import { send } from '../api/send';
import Constants from '../utils/Constants';

/** The health check is the backend's address itself. */
export const checkHealth = async () => send('', 'GET', {}, Constants.backendUrl).then(() => true);
