#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Windows' Apps & features runs our executable with this argument.
    if pake_ui_lib::handle_cli_uninstall() {
        return;
    }
    pake_ui_lib::run();
}
