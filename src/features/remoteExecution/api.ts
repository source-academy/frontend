import { apiClient } from 'src/commons/api/apiClient';
import { ApiError } from 'src/commons/api/errors';
import { showApiError } from 'src/commons/api/showApiError';
import { HTTP_STATUS } from 'src/commons/utils/httpStatus';

import type { Device, WebSocketEndpointInformation } from './RemoteExecutionTypes';

export const fetchDevices = async () => apiClient.get<Device[]>('devices');

export const getDeviceWSEndpoint = async (device: Device) =>
  apiClient.get<WebSocketEndpointInformation>(`devices/${device.id}/ws_endpoint`);

/**
 * The changes to a device are made from a dialog, which shows the message of what they throw: the
 * backend's own for a conflict. Other failures are reported to the user as well.
 */
async function change<T>(request: Promise<T>, failure: string) {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT) {
      throw new Error(`${failure}: ${await error.response.text()}`);
    }
    showApiError(error);
    throw new Error('Unknown error occurred.');
  }
}

export const registerDevice = async (device: Omit<Device, 'id'>) =>
  change(apiClient.post<Device>('devices', device), 'Failed to register');

export const editDevice = async ({ id, title }: Pick<Device, 'id' | 'title'>) =>
  change(apiClient.postForStatus(`devices/${id}`, { title }), 'Failed to edit');

export const deleteDevice = async ({ id }: Pick<Device, 'id'>) =>
  change(apiClient.delete(`devices/${id}`), 'Failed to delete');
