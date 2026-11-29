//! Replaces the icon resource in a copied runtime executable.
//!
//! The runtime re-asserts both window icons from the executable's resources on
//! Windows, so patching the PE is what gives a generated app its own icon in
//! the title bar, taskbar and Start menu.

use image::{imageops::FilterType, RgbaImage};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use windows_sys::Win32::Foundation::GetLastError;
use windows_sys::Win32::System::LibraryLoader::{
    BeginUpdateResourceW, EndUpdateResourceW, UpdateResourceW,
};

const RT_ICON: usize = 3;
const RT_GROUP_ICON: usize = 14;
const ICON_GROUP_ID: usize = 1;
const ICON_SIZES: [u32; 9] = [16, 20, 24, 32, 40, 48, 64, 128, 256];

pub fn replace_exe_icons(exe: &Path, image: &RgbaImage) -> Result<(), String> {
    let mut dibs = Vec::with_capacity(ICON_SIZES.len());
    for size in ICON_SIZES {
        dibs.push(dib_icon(image, size));
    }

    let mut group = Vec::with_capacity(6 + ICON_SIZES.len() * 14);
    push_u16(&mut group, 0);
    push_u16(&mut group, 1);
    push_u16(&mut group, ICON_SIZES.len() as u16);
    for (index, size) in ICON_SIZES.iter().enumerate() {
        group.push(if *size >= 256 { 0 } else { *size as u8 });
        group.push(if *size >= 256 { 0 } else { *size as u8 });
        group.push(0);
        group.push(0);
        push_u16(&mut group, 1);
        push_u16(&mut group, 32);
        push_u32(&mut group, dibs[index].len() as u32);
        push_u16(&mut group, (index + 1) as u16);
    }

    let wide: Vec<u16> = exe
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    unsafe {
        let handle = BeginUpdateResourceW(wide.as_ptr(), 0);
        if handle.is_null() {
            return Err(win_error("BeginUpdateResourceW"));
        }
        let mut ok = true;
        for (index, dib) in dibs.iter().enumerate() {
            let id = (index + 1) as usize as *const u16;
            let updated = UpdateResourceW(
                handle,
                RT_ICON as *const u16,
                id,
                0,
                dib.as_ptr() as *const core::ffi::c_void,
                dib.len() as u32,
            );
            if updated == 0 {
                ok = false;
                break;
            }
        }
        if ok {
            let updated = UpdateResourceW(
                handle,
                RT_GROUP_ICON as *const u16,
                ICON_GROUP_ID as usize as *const u16,
                0,
                group.as_ptr() as *const core::ffi::c_void,
                group.len() as u32,
            );
            if updated == 0 {
                ok = false;
            }
        }
        let error = if ok { 0 } else { GetLastError() };
        EndUpdateResourceW(handle, if ok { 0 } else { 1 });
        if !ok {
            return Err(format!("UpdateResourceW failed with Windows error {error}"));
        }
    }
    Ok(())
}

fn dib_icon(image: &RgbaImage, size: u32) -> Vec<u8> {
    let resized = image::imageops::resize(image, size, size, FilterType::Lanczos3);
    let mask_stride = ((size + 31) / 32) * 4;
    let mut out = Vec::with_capacity(40 + (size * size * 4) as usize + (mask_stride * size) as usize);
    push_u32(&mut out, 40);
    out.extend_from_slice(&(size as i32).to_le_bytes());
    out.extend_from_slice(&((size as i32) * 2).to_le_bytes());
    push_u16(&mut out, 1);
    push_u16(&mut out, 32);
    push_u32(&mut out, 0);
    push_u32(&mut out, size * size * 4);
    out.extend_from_slice(&0i32.to_le_bytes());
    out.extend_from_slice(&0i32.to_le_bytes());
    push_u32(&mut out, 0);
    push_u32(&mut out, 0);
    for y in (0..size).rev() {
        for x in 0..size {
            let pixel = resized.get_pixel(x, y).0;
            out.push(pixel[2]);
            out.push(pixel[1]);
            out.push(pixel[0]);
            out.push(pixel[3]);
        }
    }
    out.extend(std::iter::repeat(0u8).take((mask_stride * size) as usize));
    out
}

fn push_u16(buffer: &mut Vec<u8>, value: u16) {
    buffer.extend_from_slice(&value.to_le_bytes());
}

fn push_u32(buffer: &mut Vec<u8>, value: u32) {
    buffer.extend_from_slice(&value.to_le_bytes());
}

fn win_error(name: &str) -> String {
    format!("{name} failed with Windows error {}", unsafe { GetLastError() })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dib_has_a_header_and_mask() {
        let image = RgbaImage::from_pixel(8, 8, image::Rgba([1, 2, 3, 255]));
        let dib = dib_icon(&image, 16);
        assert_eq!(u32::from_le_bytes(dib[0..4].try_into().unwrap()), 40);
        assert_eq!(i32::from_le_bytes(dib[4..8].try_into().unwrap()), 16);
        assert_eq!(i32::from_le_bytes(dib[8..12].try_into().unwrap()), 32);
        assert_eq!(dib.len(), 40 + 16 * 16 * 4 + 64);
    }
}
