function fail(
  res,
  message
) {
  return res.status(400).json({
    success: false,
    message
  });
}

function getValue(
  req,
  field
) {
  return req.body?.[field];
}

/* ==================================
   REQUIRED
================================== */

exports.required =
  (...fields) =>
  (
    req,
    res,
    next
  ) => {
    try {
      for (const field of fields) {
        const value =
          getValue(
            req,
            field
          );

        const empty =
          value ===
            undefined ||
          value ===
            null ||
          (
            typeof value ===
              "string" &&
            value
              .trim()
              .length === 0
          );

        if (empty) {
          return fail(
            res,
            `${field} is required`
          );
        }
      }

      return next();
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Validation failed"
      });
    }
  };

/* ==================================
   MIN LENGTH
================================== */

exports.minLength =
  (
    field,
    length = 1
  ) =>
  (
    req,
    res,
    next
  ) => {
    try {
      const value =
        String(
          getValue(
            req,
            field
          ) || ""
        ).trim();

      if (
        value.length <
        length
      ) {
        return fail(
          res,
          `${field} must be at least ${length} characters`
        );
      }

      return next();
    } catch {
      return fail(
        res,
        "Validation failed"
      );
    }
  };

/* ==================================
   MAX LENGTH
================================== */

exports.maxLength =
  (
    field,
    length = 255
  ) =>
  (
    req,
    res,
    next
  ) => {
    const value =
      String(
        getValue(
          req,
          field
        ) || ""
      ).trim();

    if (
      value.length >
      length
    ) {
      return fail(
        res,
        `${field} must be at most ${length} characters`
      );
    }

    return next();
  };

/* ==================================
   IS NUMBER
================================== */

exports.isNumber =
  (field) =>
  (
    req,
    res,
    next
  ) => {
    try {
      const raw =
        getValue(
          req,
          field
        );

      if (
        raw ===
          undefined ||
        raw === null ||
        String(raw)
          .trim() === ""
      ) {
        return fail(
          res,
          `${field} must be a number`
        );
      }

      const value =
        Number(raw);

      if (
        Number.isNaN(
          value
        )
      ) {
        return fail(
          res,
          `${field} must be a number`
        );
      }

      return next();
    } catch {
      return fail(
        res,
        "Validation failed"
      );
    }
  };

/* ==================================
   MIN VALUE
================================== */

exports.min =
  (
    field,
    minValue = 0
  ) =>
  (
    req,
    res,
    next
  ) => {
    const value =
      Number(
        getValue(
          req,
          field
        )
      );

    if (
      Number.isNaN(
        value
      ) ||
      value <
        minValue
    ) {
      return fail(
        res,
        `${field} must be at least ${minValue}`
      );
    }

    return next();
  };

/* ==================================
   MAX VALUE
================================== */

exports.max =
  (
    field,
    maxValue
  ) =>
  (
    req,
    res,
    next
  ) => {
    const value =
      Number(
        getValue(
          req,
          field
        )
      );

    if (
      Number.isNaN(
        value
      ) ||
      value >
        maxValue
    ) {
      return fail(
        res,
        `${field} must be at most ${maxValue}`
      );
    }

    return next();
  };

/* ==================================
   ENUM
================================== */

exports.oneOf =
  (
    field,
    values = []
  ) =>
  (
    req,
    res,
    next
  ) => {
    const value =
      String(
        getValue(
          req,
          field
        ) || ""
      )
        .trim()
        .toLowerCase();

    const allowed =
      values.map((x) =>
        String(x)
          .trim()
          .toLowerCase()
      );

    if (
      !allowed.includes(
        value
      )
    ) {
      return fail(
        res,
        `${field} has invalid value`
      );
    }

    return next();
  };