# Lightmeter

Lightmeter uses your phone's camera to recommend **shutter speed, aperture, and ISO** for a manual exposure. Leave all three on auto or lock up to two and let the meter calculate the rest. Dial the suggested values into your camera yourself; Lightmeter doesn't change the phone's camera settings.

## Get started

Open [index.html](index.html) in a browser. Lightmeter tries to start the camera automatically. Allow access if prompted. If you decline or the camera is unavailable, the meter uses the included photo. Tap **Start camera** to retry or **Stop camera** to return to the demo.

**Use your phone's camera:** Serve `index.html`, `styles.css`, `app.js`, `exposure.js`, and `sample.js` together on an HTTPS static host. Browsers also allow `localhost` on the same device, but a computer's local network address over plain HTTP isn't a secure connection.

The app uses vanilla JavaScript, HTML, and CSS, with no dependencies or build step.

## Take a reading

1. Frame your subject. **Average** reads the whole frame, **Center** gives more weight to the middle, and **Spot** reads a small area. Tap the preview to place the spot meter.
2. Drag a wheel or tap its value to pick and lock a setting. Tap the lock icon to hold the current value or release it back to auto.
3. Adjust **Exposure compensation** in thirds of a stop, from -3 to +3 EV. Positive values brighten the shot; negative values darken it.
4. Pause the meter to copy the settings. **Reset** releases all locks and returns compensation to zero.

For example, in the demo's default Center mode, lock **f/5.6** and **ISO 100**. The meter recommends **1/160 s**. At **+1 EV**, it changes to **1/80 s**, doubling the exposure time without changing the locked values.

## Tune the recommendations

In **Meter settings**, choose **Balanced** for handheld shots, **Portrait** for a wider aperture, **Landscape** for more depth of field, or **Action** for a faster shutter. Set **Widest aperture in auto** to the lowest f-number your camera lens supports.

The meter estimates the scene's exposure value at ISO 100 using preview brightness. Tap **Estimated** to check the basis for the reading:

- If the browser reports ISO and shutter speed, set **Phone lens aperture** to match the active phone lens.
- Otherwise, set **Camera lighting reference** to match the scene. Phone auto-exposure can make very different lighting conditions look equally bright in the preview, so check a test shot.

If the meter warns that the shot would be overexposed or underexposed, release a lock to give it more options.

## Privacy

Camera frames are processed locally, not saved or uploaded. **Pause** freezes the reading while keeping the camera available. **Stop camera** releases the camera and returns to the demo.

The demo uses a color-graded [CC0 sunrise photograph from Pixnio](https://pixnio.com/nature-landscapes/sunrise/cloud-mountain-peak-sunrise-dawn-mountain-sky-backlit-landscape-dusk), embedded in `sample.js` for offline use.
