//! Reading the text in pictures, with the text recognition built into Windows (Windows.Media.Ocr).
//! It runs on this computer, needs no download, and reads the languages installed in Windows settings.

use serde::Serialize;

#[derive(Serialize)]
pub struct Word {
    pub text: String,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

#[derive(Serialize)]
pub struct Line {
    pub text: String,
    pub words: Vec<Word>,
}

#[derive(Serialize)]
pub struct Reading {
    /// the language it read in, e.g. "English (United States)"
    pub language: String,
    /// every line, one per row
    pub text: String,
    pub lines: Vec<Line>,
    pub width: u32,
    pub height: u32,
}

#[derive(Serialize)]
pub struct Lang {
    pub tag: String,
    pub name: String,
}

#[cfg(windows)]
fn fail(e: windows::core::Error) -> String {
    format!("EIO: {}", e.message())
}

#[cfg(windows)]
fn start_winrt() {
    use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};
    // a worker thread may not have Windows Runtime started yet; starting it twice is harmless
    unsafe {
        let _ = RoInitialize(RO_INIT_MULTITHREADED);
    }
}

/// The languages Windows can read text in on this computer.
#[cfg(windows)]
pub fn languages() -> Result<Vec<Lang>, String> {
    use windows::Media::Ocr::OcrEngine;
    start_winrt();
    let mut out = Vec::new();
    for l in OcrEngine::AvailableRecognizerLanguages().map_err(fail)? {
        out.push(Lang {
            tag: l.LanguageTag().map_err(fail)?.to_string(),
            name: l.DisplayName().map_err(fail)?.to_string(),
        });
    }
    Ok(out)
}

#[cfg(windows)]
fn stream_of(bytes: &[u8]) -> Result<windows::Storage::Streams::InMemoryRandomAccessStream, String> {
    use windows::Storage::Streams::{DataWriter, InMemoryRandomAccessStream};
    let stream = InMemoryRandomAccessStream::new().map_err(fail)?;
    let writer = DataWriter::CreateDataWriter(&stream).map_err(fail)?;
    writer.WriteBytes(bytes).map_err(fail)?;
    writer.StoreAsync().map_err(fail)?.join().map_err(fail)?;
    writer.FlushAsync().map_err(fail)?.join().map_err(fail)?;
    writer.DetachStream().map_err(fail)?;
    stream.Seek(0).map_err(fail)?;
    Ok(stream)
}

/// Open a picture the web view can't, such as an iPhone's HEIC photo, with the decoders built into Windows.
/// Gives back a JPEG, the right way up.
#[cfg(windows)]
pub fn to_jpeg(bytes: &[u8]) -> Result<Vec<u8>, String> {
    use windows::Graphics::Imaging::{
        BitmapAlphaMode, BitmapDecoder, BitmapEncoder, BitmapPixelFormat, BitmapTransform, ColorManagementMode, ExifOrientationMode,
    };
    use windows::Storage::Streams::{DataReader, InMemoryRandomAccessStream};

    start_winrt();
    let bitmap = BitmapDecoder::CreateAsync(&stream_of(bytes)?)
        .and_then(|d| d.join())
        .and_then(|d| {
            d.GetSoftwareBitmapTransformedAsync(
                BitmapPixelFormat::Bgra8,
                BitmapAlphaMode::Ignore,
                &BitmapTransform::new()?,
                ExifOrientationMode::RespectExifOrientation,
                ColorManagementMode::ColorManageToSRgb,
            )
        })
        .and_then(|b| b.join())
        .map_err(|_| "ENOTSUP: Windows couldn't open this picture".to_string())?;
    let out = InMemoryRandomAccessStream::new().map_err(fail)?;
    let encoder = BitmapEncoder::CreateAsync(BitmapEncoder::JpegEncoderId().map_err(fail)?, &out).map_err(fail)?.join().map_err(fail)?;
    encoder.SetSoftwareBitmap(&bitmap).map_err(fail)?;
    encoder.FlushAsync().map_err(fail)?.join().map_err(fail)?;
    let size = out.Size().map_err(fail)? as u32;
    let reader = DataReader::CreateDataReader(&out.GetInputStreamAt(0).map_err(fail)?).map_err(fail)?;
    reader.LoadAsync(size).map_err(fail)?.join().map_err(fail)?;
    let mut data = vec![0u8; size as usize];
    reader.ReadBytes(&mut data).map_err(fail)?;
    Ok(data)
}

#[cfg(not(windows))]
pub fn to_jpeg(_bytes: &[u8]) -> Result<Vec<u8>, String> {
    Err("ENOTSUP: this picture needs Windows to open for now".into())
}

/// Read the text in a picture (PNG, JPEG, BMP, GIF, TIFF). `lang` is a language tag such as "en-US";
/// empty means the languages of the person's Windows profile.
#[cfg(windows)]
pub fn read(bytes: &[u8], lang: &str) -> Result<Reading, String> {
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::{BitmapDecoder, BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;

    start_winrt();
    let stream = stream_of(bytes)?;
    let decoder = BitmapDecoder::CreateAsync(&stream)
        .map_err(fail)?
        .join()
        .map_err(|_| "EINVAL: this picture couldn't be opened".to_string())?;
    let (width, height) = (decoder.PixelWidth().map_err(fail)?, decoder.PixelHeight().map_err(fail)?);
    let max = OcrEngine::MaxImageDimension().map_err(fail)?;
    if width > max || height > max {
        return Err(format!("EFBIG: the picture is more than {max} pixels across"));
    }
    let bitmap = decoder.GetSoftwareBitmapAsync().map_err(fail)?.join().map_err(fail)?;
    let bitmap = SoftwareBitmap::Convert(&bitmap, BitmapPixelFormat::Bgra8).map_err(fail)?;

    let engine = if lang.is_empty() {
        OcrEngine::TryCreateFromUserProfileLanguages()
    } else {
        OcrEngine::TryCreateFromLanguage(&Language::CreateLanguage(&HSTRING::from(lang)).map_err(fail)?)
    }
    .map_err(|_| "ENOTSUP: Windows has no text recognition for this language. Add it in Settings › Time & language › Language & region.".to_string())?;
    let language = engine.RecognizerLanguage().and_then(|l| l.DisplayName()).map(|s| s.to_string()).unwrap_or_default();

    let result = engine.RecognizeAsync(&bitmap).map_err(fail)?.join().map_err(fail)?;
    let mut lines = Vec::new();
    for line in result.Lines().map_err(fail)? {
        let mut words = Vec::new();
        for w in line.Words().map_err(fail)? {
            let r = w.BoundingRect().map_err(fail)?;
            words.push(Word { text: w.Text().map_err(fail)?.to_string(), x: r.X, y: r.Y, w: r.Width, h: r.Height });
        }
        lines.push(Line { text: line.Text().map_err(fail)?.to_string(), words });
    }
    let text = lines.iter().map(|l| l.text.as_str()).collect::<Vec<_>>().join("\n");
    Ok(Reading { language, text, lines, width, height })
}

#[cfg(not(windows))]
pub fn languages() -> Result<Vec<Lang>, String> {
    Ok(Vec::new())
}

#[cfg(not(windows))]
pub fn read(_bytes: &[u8], _lang: &str) -> Result<Reading, String> {
    Err("ENOTSUP: reading text in pictures needs Windows for now".into())
}
