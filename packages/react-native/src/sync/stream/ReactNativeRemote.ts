import { LogLevels, PowerSyncLogger } from '@powersync/common';
import { AbstractRemote, FetchOptions, InternalConnector } from '@powersync/shared-internals';
import { Platform } from 'react-native';
import { WebSocketSupport, WebSocketSyncStreamPlatform } from '@powersync/shared-internals/websockets';
import { defaultFetchImplementation, PowerSyncFetchImplementation } from './fetch.js';

export const STREAMING_POST_TIMEOUT_MS = 30_000;

export interface ReactNativeRemoteOptions {
  fetchImplementation?: PowerSyncFetchImplementation;
}

export class ReactNativeRemote extends AbstractRemote {
  constructor(
    protected connector: InternalConnector,
    logger: PowerSyncLogger,
    readonly options?: ReactNativeRemoteOptions
  ) {
    super(connector, logger);
  }

  protected async fetch(options: FetchOptions): Promise<Response> {
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const { expectStreamingResponse } = options;
    if (expectStreamingResponse) {
      timeout =
        Platform.OS == 'android'
          ? setTimeout(() => {
              this.logger.log({
                level: LogLevels.warn,
                message: `HTTP Streaming POST is taking longer than ${Math.ceil(
                  STREAMING_POST_TIMEOUT_MS / 1000
                )} seconds to resolve. If using a debug build, please ensure Flipper Network plugin is disabled.`
              });
            }, STREAMING_POST_TIMEOUT_MS)
          : null;
    }

    try {
      const fetchImpl = this.options?.fetchImplementation ?? defaultFetchImplementation(this.logger);

      if (expectStreamingResponse && !fetchImpl.supportsStreams) {
        // We can't fall back to the default fetch() implementation since we need a response stream.
        const errorMessage =
          'The PowerSync SDK requires a fetch() implementation capable of streaming responses, which React Native ' +
          'does not support natively. The SDK was unable to import `expo/fetch`. ' +
          "If you're not using expo, consider passing a custom fetchImplementation via the remote option on " +
          'the PowerSyncDatabase constructor, or use `SyncStreamConnectionMethod.WEB_SOCKET` on your connect() call.';

        throw new Error(errorMessage);
      }

      return fetchImpl.run(options);
    } finally {
      if (timeout != null) clearTimeout(timeout);
    }
  }

  protected loadWebSocketSupport(platform: WebSocketSyncStreamPlatform): Promise<WebSocketSupport> {
    return Promise.resolve((websockets ??= new WebSocketSupport(platform)));
  }

  createSocket(url: string): WebSocket {
    /**
     * React Native's WebSocket implementation accepts a third options argument
     * supporting custom request headers, which is not part of the DOM type.
     *
     * Setting a `User-Agent` header is required to connect to PowerSync service
     * deployments sitting behind proxies or WAFs that reject requests without
     * one.
     */
    const WebSocketWithHeaders = WebSocket as unknown as new (
      url: string,
      protocols: null,
      options: { headers: Record<string, string> }
    ) => WebSocket;

    return new WebSocketWithHeaders(url, null, {
      headers: {
        'User-Agent': this.getUserAgent()
      }
    });
  }

  getUserAgent(): string {
    return [
      super.getUserAgent(),
      `powersync-react-native`,
      `react-native/${Platform.constants.reactNativeVersion.major}.${Platform.constants.reactNativeVersion.minor}`,
      `${Platform.OS}/${Platform.Version}`
    ].join(' ');
  }
}

let websockets: WebSocketSupport | undefined;
