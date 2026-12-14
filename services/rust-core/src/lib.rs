//! Small, dependency-free primitives shared by Opexnal Rust services.
//! This crate deliberately contains no payment execution or secret handling.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ValidationError {
    EmptyIdentifier,
    IdentifierTooLong,
    InvalidPageSize,
    InvalidAmount,
}

pub fn validate_identifier(value: &str) -> Result<(), ValidationError> {
    if value.trim().is_empty() {
        return Err(ValidationError::EmptyIdentifier);
    }
    if value.len() > 128 {
        return Err(ValidationError::IdentifierTooLong);
    }
    if !value.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_:. ".contains(&b)) {
        return Err(ValidationError::EmptyIdentifier);
    }
    Ok(())
}

pub fn bounded_page_size(value: u32) -> Result<u32, ValidationError> {
    if !(1..=100).contains(&value) {
        return Err(ValidationError::InvalidPageSize);
    }
    Ok(value)
}

/// Validate a positive integer amount in the smallest currency unit (e.g. paise).
pub fn validate_minor_amount(value: i64) -> Result<i64, ValidationError> {
    if !(1..=100_000_000_000).contains(&value) {
        return Err(ValidationError::InvalidAmount);
    }
    Ok(value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_unbounded_pagination() {
        assert_eq!(bounded_page_size(101), Err(ValidationError::InvalidPageSize));
    }

    #[test]
    fn accepts_valid_minor_amount() {
        assert_eq!(validate_minor_amount(12_500), Ok(12_500));
    }

    #[test]
    fn rejects_zero_amount() {
        assert_eq!(validate_minor_amount(0), Err(ValidationError::InvalidAmount));
    }
}
