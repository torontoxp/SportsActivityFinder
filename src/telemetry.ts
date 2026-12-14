import TelemetryDeck from '@telemetrydeck/sdk';

declare global {
    interface Window {
        goatcounter?: { count: (options: { path: string; event: boolean }) => void };
        sa_event?: (eventName: string, metadata?: Record<string, unknown>) => void;
        umami?: { track: (eventName: string, metadata?: Record<string, unknown>) => void };
    }
}

const getDeviceId = () => {
    let deviceId = localStorage.getItem('td_device_id');
    if (!deviceId) {
        deviceId = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2) + Date.now().toString(36);
        localStorage.setItem('td_device_id', deviceId);
    }
    return deviceId;
};

const td = new TelemetryDeck({
    appID: 'BCAC984C-9FFF-47DD-96FD-367CE083FBCD',
    clientUser: getDeviceId(),
});

export const trackTelemetryDeckEvent = (eventName: string) => {
    try {
        td.signal(eventName);
    } catch (error) {
        console.error('TelemetryDeck Error:', error);
    }
};

export const goatCounterEvent = (path: string, event: boolean = false) => {
    try {
        if (window.goatcounter?.count) {
            window.goatcounter.count({
                path: path,
                event: event
            });
        }
    } catch (error) {
        console.error('GoatCounter Error:', error);
    }
};

export const simpleAnalyticsEvent = (eventName: string, metadata?: Record<string, unknown>) => {
    try {
        if (window.sa_event) {
            window.sa_event(eventName, metadata);
        }
    } catch (error) {
        console.error('SimpleAnalytics Error:', error);
    }
};

export const trackUmamiEvent = (eventName: string, metadata?: Record<string, unknown>) => {
    try {
        if (window.umami?.track) {
            window.umami.track(eventName, metadata);
        }
    } catch (error) {
        console.error('UmamiEvent Error:', error);
    }
};

export const trackPWAInstall = (source: string = 'appinstalled') => {
    try {
        trackTelemetryDeckEvent(`pwa_installed:${source}`);
        goatCounterEvent(`pwa_installed/${source}`, true);
        simpleAnalyticsEvent('pwa_installed', { source });
    } catch (error) {
        console.error('PWA Install Tracking Error:', error);
    }
};

