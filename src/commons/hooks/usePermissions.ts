import { permissionsFor } from '../permissions/permissions';
import { useAppSelector } from './useAppSelector';

/** The permissions of the user in the current course. */
export const usePermissions = () => permissionsFor(useAppSelector(state => state.session.role));
