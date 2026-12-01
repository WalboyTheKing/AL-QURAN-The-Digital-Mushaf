package com.alquran.digitalmushaf;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

public class AudioPlaybackService extends Service {

    public static final String CHANNEL_ID = "alquran_media_playback";
    public static final int NOTIFICATION_ID = 1001;

    public static final String ACTION_UPDATE = "com.alquran.digitalmushaf.ACTION_UPDATE";
    public static final String ACTION_PLAY = "com.alquran.digitalmushaf.ACTION_PLAY";
    public static final String ACTION_PAUSE = "com.alquran.digitalmushaf.ACTION_PAUSE";
    public static final String ACTION_TOGGLE = "com.alquran.digitalmushaf.ACTION_TOGGLE";
    public static final String ACTION_NEXT = "com.alquran.digitalmushaf.ACTION_NEXT";
    public static final String ACTION_PREV = "com.alquran.digitalmushaf.ACTION_PREV";
    public static final String ACTION_STOP = "com.alquran.digitalmushaf.ACTION_STOP";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_IS_PLAYING = "isPlaying";

    private MediaSession mediaSession;
    private NotificationManager notificationManager;
    private PowerManager.WakeLock wakeLock;
    private Bitmap largeIcon;

    private String currentTitle = "AL-QURAN";
    private String currentArtist = "Mishary Rashid Al-Afasy";
    private boolean currentIsPlaying = false;
    private boolean isForeground = false;

    @Override
    public void onCreate() {
        super.onCreate();
        notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        createNotificationChannel();

        try {
            largeIcon = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
        } catch (Exception ignored) {
            largeIcon = null;
        }

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AlQuran::AudioPlayback");
            wakeLock.setReferenceCounted(false);
        }

        mediaSession = new MediaSession(this, "AlQuranMediaSession");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                MainActivity.dispatchMediaAction("play");
            }

            @Override
            public void onPause() {
                MainActivity.dispatchMediaAction("pause");
            }

            @Override
            public void onSkipToNext() {
                MainActivity.dispatchMediaAction("next");
            }

            @Override
            public void onSkipToPrevious() {
                MainActivity.dispatchMediaAction("prev");
            }

            @Override
            public void onStop() {
                MainActivity.dispatchMediaAction("stop");
                stopPlaybackService();
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopPlaybackService();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            if (!isForeground) {
                startForegroundCompat(buildNotification());
            }
            stopPlaybackService();
            return START_NOT_STICKY;
        }

        if (ACTION_PREV.equals(action)) {
            MainActivity.dispatchMediaAction("prev");
            return START_NOT_STICKY;
        }

        if (ACTION_NEXT.equals(action)) {
            MainActivity.dispatchMediaAction("next");
            return START_NOT_STICKY;
        }

        if (ACTION_PLAY.equals(action)) {
            currentIsPlaying = true;
            MainActivity.dispatchMediaAction("play");
        } else if (ACTION_PAUSE.equals(action)) {
            currentIsPlaying = false;
            MainActivity.dispatchMediaAction("pause");
        } else if (ACTION_TOGGLE.equals(action)) {
            currentIsPlaying = !currentIsPlaying;
            MainActivity.dispatchMediaAction("toggle");
        } else {
            String title = intent.getStringExtra(EXTRA_TITLE);
            String artist = intent.getStringExtra(EXTRA_ARTIST);
            if (title != null && !title.trim().isEmpty()) {
                currentTitle = title;
            }
            if (artist != null && !artist.trim().isEmpty()) {
                currentArtist = artist;
            }
            currentIsPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, false);
        }

        updateWakeLock(currentIsPlaying);
        updateMediaSessionState();

        Notification notification = buildNotification();
        if (currentIsPlaying || !isForeground) {
            startForegroundCompat(notification);
        } else {
            detachForegroundButKeepNotification(notification);
        }

        return START_NOT_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && notificationManager != null) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Lecture du Coran",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Contrôles de lecture audio en arrière-plan");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            notificationManager.createNotificationChannel(channel);
        }
    }

    private void updateMediaSessionState() {
        if (mediaSession == null) return;

        long actions = PlaybackState.ACTION_PLAY
            | PlaybackState.ACTION_PAUSE
            | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT
            | PlaybackState.ACTION_SKIP_TO_PREVIOUS
            | PlaybackState.ACTION_STOP;

        int state = currentIsPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        PlaybackState playbackState = new PlaybackState.Builder()
            .setActions(actions)
            .setState(state, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1.0f)
            .build();
        mediaSession.setPlaybackState(playbackState);

        MediaMetadata.Builder metaBuilder = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "AL-QURAN — Digital Mushaf");
        if (largeIcon != null) {
            metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, largeIcon);
        }
        mediaSession.setMetadata(metaBuilder.build());
    }

    private PendingIntent buildServicePendingIntent(String action, int requestCode) {
        Intent intent = new Intent(this, AudioPlaybackService.class);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getService(this, requestCode, intent, flags);
    }

    private PendingIntent buildContentIntent() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(this, 10, openIntent, flags);
    }

    private Notification buildNotification() {
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        Notification.Action prevAction = new Notification.Action.Builder(
            android.R.drawable.ic_media_previous,
            "Précédent",
            buildServicePendingIntent(ACTION_PREV, 1)
        ).build();

        Notification.Action toggleAction = new Notification.Action.Builder(
            currentIsPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
            currentIsPlaying ? "Pause" : "Lire",
            buildServicePendingIntent(ACTION_TOGGLE, 2)
        ).build();

        Notification.Action nextAction = new Notification.Action.Builder(
            android.R.drawable.ic_media_next,
            "Suivant",
            buildServicePendingIntent(ACTION_NEXT, 3)
        ).build();

        Notification.MediaStyle mediaStyle = new Notification.MediaStyle()
            .setMediaSession(mediaSession.getSessionToken())
            .setShowActionsInCompactView(0, 1, 2);

        builder
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(currentTitle)
            .setContentText(currentArtist)
            .setContentIntent(buildContentIntent())
            .setDeleteIntent(buildServicePendingIntent(ACTION_STOP, 4))
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setOngoing(currentIsPlaying)
            .addAction(prevAction)
            .addAction(toggleAction)
            .addAction(nextAction)
            .setStyle(mediaStyle);

        if (largeIcon != null) {
            builder.setLargeIcon(largeIcon);
        }

        return builder.build();
    }

    private void startForegroundCompat(Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        isForeground = true;
    }

    private void detachForegroundButKeepNotification(Notification notification) {
        if (isForeground) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_DETACH);
            } else {
                stopForeground(false);
            }
            isForeground = false;
        }
        if (notificationManager != null) {
            notificationManager.notify(NOTIFICATION_ID, notification);
        }
    }

    private void stopPlaybackService() {
        updateWakeLock(false);
        if (isForeground) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
            isForeground = false;
        }
        if (notificationManager != null) {
            notificationManager.cancel(NOTIFICATION_ID);
        }
        stopSelf();
    }

    private void updateWakeLock(boolean active) {
        if (wakeLock == null) return;
        try {
            if (active && !wakeLock.isHeld()) {
                wakeLock.acquire(4 * 60 * 60 * 1000L);
            } else if (!active && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
            // Ignore wake lock edge cases on OEM devices
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        MainActivity.dispatchMediaAction("stop");
        stopPlaybackService();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        updateWakeLock(false);
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        isForeground = false;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
