package com.betabothub.moviebox;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;

final class NotificationHelper {
    static final String RELEASE_CHANNEL = "movie_releases";
    static final String DOWNLOAD_CHANNEL = "movie_downloads";

    private NotificationHelper() { }

    static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;

        NotificationChannel releases = new NotificationChannel(
                RELEASE_CHANNEL,
                "New Movies & Web Series",
                NotificationManager.IMPORTANCE_HIGH);
        releases.setDescription("Latest 2026 movies and web series added to MOVIE BOX");
        manager.createNotificationChannel(releases);

        NotificationChannel downloads = new NotificationChannel(
                DOWNLOAD_CHANNEL,
                "Downloads",
                NotificationManager.IMPORTANCE_DEFAULT);
        downloads.setDescription("Completed MOVIE BOX video downloads");
        manager.createNotificationChannel(downloads);
    }

    static void showRelease(
            Context context,
            int movieId,
            String title,
            String releaseDate,
            String mediaType,
            String watchUrl,
            boolean isNew2026) {
        String targetUrl = (watchUrl != null && !watchUrl.isEmpty())
                ? (watchUrl.startsWith("http") ? watchUrl : MainActivity.BASE_URL + watchUrl)
                : MainActivity.MOVIES_URL;

        Intent open = new Intent(context, MainActivity.class)
                .putExtra(MainActivity.EXTRA_OPEN_URL, targetUrl)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(
                context,
                movieId,
                open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        String kind = "tv".equalsIgnoreCase(mediaType) ? "Web Series" : "Movie";
        String badge = isNew2026 ? "2026 NEW " + kind : "New " + kind;
        String detail = (releaseDate == null || releaseDate.isEmpty())
                ? badge + " · Now streaming in HD"
                : badge + " (" + releaseDate + ") · Watch now";

        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, RELEASE_CHANNEL)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title)
                .setContentText(detail)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(detail + " on MOVIE BOX"))
                .setContentIntent(pending)
                .setAutoCancel(true)
                .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setColor(0xFFFF9F1C);

        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.notify(20_000 + movieId, notification.build());
    }
}
