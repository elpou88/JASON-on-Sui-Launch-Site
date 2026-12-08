/// Minimal interface for the already-published SUIPUMP coin type.
/// The address, module, struct name, and DROP ability must match the live
/// package; the implementation is not part of this dependency.
module suipump::suipump;

public struct SUIPUMP has drop {
    dummy_field: bool,
}