package com.gradepace.app;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;

/**
 * The picture on the Home Screen widget: an arch looking out to sea, with the grade that class
 * needs written on the sun. The Android half of ArchPicture in GradePaceWidget.swift, with the same
 * paintings (scripts/widget-art) and the same numbers, 200 by 172.
 */
final class ArchPicture {

    private static final int W = 200;
    private static final int H = 172;
    private static final float SCALE = 2.6f;
    private static final RectF HOLE = new RectF(17, 20, 183, 165);
    private static final float SUN_X = 100;
    private static final float SUN_Y = 101;
    private static final float SUN_R = 46;
    private static final int[] FLOWERS = {
        R.drawable.widget_flowers1, R.drawable.widget_flowers2, R.drawable.widget_flowers3,
        R.drawable.widget_flowers4, R.drawable.widget_flowers5, R.drawable.widget_flowers6,
    };

    private ArchPicture() {}

    /** `night` picks the moonlit paintings. `number` can be empty. */
    static Bitmap draw(Context context, boolean night, double lit, double bloom, String number, String tag) {
        Configuration look = new Configuration(context.getResources().getConfiguration());
        look.uiMode = (look.uiMode & ~Configuration.UI_MODE_NIGHT_MASK)
            | (night ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
        Context themed = context.createConfigurationContext(look);

        Bitmap picture = Bitmap.createBitmap(Math.round(W * SCALE), Math.round(H * SCALE), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(picture);
        canvas.scale(SCALE, SCALE);

        // The arch's frame, and the sill the flowers grow from.
        Paint wall = new Paint(Paint.ANTI_ALIAS_FLAG);
        wall.setShader(new LinearGradient(0, 0, 0, H, themed.getColor(R.color.widget_wall), themed.getColor(R.color.widget_wall_low), Shader.TileMode.CLAMP));
        wall.setShadowLayer(6, 0, 2.5f, night ? 0x80050829 : 0x4078541F);
        Path frame = arch(HOLE.left - 7, HOLE.top - 7, HOLE.right + 7, HOLE.bottom + 1);
        frame.addRoundRect(5, 163, 195, 171, 2.5f, 2.5f, Path.Direction.CW);
        canvas.drawPath(frame, wall);

        // The view: every ray in shade, then the lit ones over the top.
        Path hole = arch(HOLE.left, HOLE.top, HOLE.right, HOLE.bottom);
        canvas.drawPath(hole, painting(themed, R.drawable.widget_sky));
        int rays = NextUp.litRays(lit);
        if (rays > 0) {
            Path light = new Path(hole);
            if (rays < NextUp.RAYS) {
                Path wedge = new Path();
                wedge.moveTo(SUN_X, SUN_Y);
                wedge.arcTo(new RectF(SUN_X - 300, SUN_Y - 300, SUN_X + 300, SUN_Y + 300), -90, 360f * rays / NextUp.RAYS);
                wedge.close();
                light.op(wedge, Path.Op.INTERSECT);
            }
            canvas.drawPath(light, painting(themed, R.drawable.widget_lit));
        }
        // The thickness of the wall, lit from the left.
        Path edge = new Path(hole);
        edge.op(arch(HOLE.left + 4.5f, HOLE.top + 4.5f, HOLE.right + 4.5f, HOLE.bottom + 60), Path.Op.DIFFERENCE);
        Paint shade = new Paint(Paint.ANTI_ALIAS_FLAG);
        shade.setColor(themed.getColor(R.color.widget_shade));
        canvas.drawPath(edge, shade);

        int flowers = NextUp.flowers(bloom);
        if (flowers > 0) canvas.drawRect(0, 0, W, H, painting(themed, FLOWERS[flowers - 1]));

        if (!number.isEmpty()) {
            Paint words = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
            words.setColor(0xFF15110F);
            words.setTextAlign(Paint.Align.CENTER);
            // Android's own poster face: Tanker doesn't come in a format Android can read.
            Typeface poster = Typeface.create("sans-serif-condensed", Typeface.BOLD);
            words.setTypeface(Build.VERSION.SDK_INT >= 28 ? Typeface.create(poster, 900, false) : poster);
            fit(words, number, 35);
            canvas.drawText(number, SUN_X, SUN_Y + 6, words);
            words.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
            fit(words, tag, 12.5f);
            canvas.drawText(tag, SUN_X, SUN_Y + 21, words);
        }
        return picture;
    }

    /** Straight sides under a half circle. */
    private static Path arch(float left, float top, float right, float bottom) {
        Path path = new Path();
        path.moveTo(left, bottom);
        path.arcTo(new RectF(left, top, right, top + right - left), 180, 180);
        path.lineTo(right, bottom);
        path.close();
        return path;
    }

    /** A painting as a brush, so any shape can be cut from it with smooth edges. */
    private static Paint painting(Context context, int id) {
        Bitmap art = BitmapFactory.decodeResource(context.getResources(), id);
        BitmapShader shader = new BitmapShader(art, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        android.graphics.Matrix size = new android.graphics.Matrix();
        size.setScale((float) W / art.getWidth(), (float) H / art.getHeight());
        shader.setLocalMatrix(size);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        paint.setShader(shader);
        return paint;
    }

    private static void fit(Paint paint, String text, float size) {
        paint.setTextSize(size);
        float room = SUN_R * 1.7f;
        float wide = paint.measureText(text);
        if (wide > room) paint.setTextSize(size * room / wide);
    }
}
