package com.gradepace.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

/**
 * Reads text with Google's ML Kit for the grade scanner (src/lib/nativeOcr.ts).
 * The model ships inside the app, so it works offline, is free, and the picture
 * never leaves the phone.
 */
@CapacitorPlugin(name = "TextReader")
public class TextReaderPlugin extends Plugin {

    private TextRecognizer recognizer;

    /** `image`: a base64 JPEG or PNG, already turned the right way up. */
    @PluginMethod
    public void read(PluginCall call) {
        Bitmap picture = decode(call.getString("image"));
        if (picture == null) {
            call.reject("That picture couldn't be opened.", "BAD_IMAGE");
            return;
        }
        // ML Kit refuses anything under 32 pixels, like one small table cell.
        if (picture.getWidth() < 32 || picture.getHeight() < 32) {
            JSObject empty = new JSObject();
            empty.put("words", new JSArray());
            call.resolve(empty);
            return;
        }
        if (recognizer == null) recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        recognizer
            .process(InputImage.fromBitmap(picture, 0))
            .addOnSuccessListener((text) -> call.resolve(words(text)))
            .addOnFailureListener((e) -> call.reject("The text reader stopped.", "READ_FAILED", e));
    }

    private static Bitmap decode(String base64) {
        if (base64 == null) return null;
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(data, 0, data.length);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    /** Same shape as `OcrWord` in src/lib/ocrLayout.ts: pixels, and confidence from 0 to 100. */
    private static JSObject words(Text text) {
        JSArray words = new JSArray();
        for (Text.TextBlock block : text.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                for (Text.Element element : line.getElements()) {
                    Rect box = element.getBoundingBox();
                    if (box == null) continue;
                    JSObject word = new JSObject();
                    word.put("text", element.getText());
                    word.put("conf", element.getConfidence() * 100.0);
                    word.put("x0", box.left);
                    word.put("y0", box.top);
                    word.put("x1", box.right);
                    word.put("y1", box.bottom);
                    words.put(word);
                }
            }
        }
        JSObject result = new JSObject();
        result.put("words", words);
        return result;
    }

    @Override
    protected void handleOnDestroy() {
        if (recognizer != null) recognizer.close();
        recognizer = null;
    }
}
