const jwt = require("jsonwebtoken");
const { accessTokenSecret, refreshTokenSecret } = require("../config/secrets");
const CustomError = require("../utils/customError");
const logger = require("../utils/logger");
const bcrypt = require("bcrypt");
const { prisma } = require("../lib/prisma");
const userSchema = require("../validators/userValidator");
const cookieOptions = require("../utils/cookieOptions");

exports.login = async (req, res, next) => {
  const { email, password } = req.body;

  try {
    const user = await prisma.user.findUnique({
      where: { email },
    });
    if (!user) return next(new CustomError("Invalid credentials", 401));

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return next(new CustomError("Invalid credentials", 401));

    const payload = {
      id: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = jwt.sign(payload, accessTokenSecret, {
      expiresIn: "1h",
    });
    const refreshToken = jwt.sign(payload, refreshTokenSecret, {
      expiresIn: "7d",
    });

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    res.cookie("refresh_token", refreshToken, {
      ...cookieOptions,
      path: "/api/auth",
    });

    logger.info("User login successful", {
      userId: user.id,
      email: user.email,
      ip: req.ip,
    });

    res.status(200).json({
      message: "Login successful",
      // the JWT payload stays small; the client also gets name and phone
      payload: { ...payload, name: user.name, phone: user.phone },
      accessToken,
    });
  } catch (err) {
    logger.warn("Login failed", {
      email,
      ip: req.ip,
    });
    return next(new CustomError("Login failed", 500));
  }
};

exports.refreshToken = async (req, res, next) => {
  try {
    const refreshToken = req.cookies.refresh_token;

    if (!refreshToken) {
      logger.warn("Token refresh attempted without refresh_token cookie", {
        ip: req.ip,
      });
      return next(new CustomError("No refresh token provided", 401));
    }

    const refreshTokenRecord = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });

    if (!refreshTokenRecord || refreshTokenRecord.expiresAt < new Date()) {
      logger.warn(
        "Token refresh attempted with expired or invalid refresh token",
        {
          ip: req.ip,
        },
      );
      return next(new CustomError("Refresh token expired or is invalid", 401));
    }

    jwt.verify(refreshToken, refreshTokenSecret); // still rejects a forged or expired token

    // Who the user is NOW, not when they signed in: a demoted or deleted user
    // must not keep their old role for the 7 days a refresh token lives.
    const user = await prisma.user.findUnique({
      where: { id: refreshTokenRecord.userId },
      select: { id: true, email: true, role: true },
    });
    if (!user) {
      res.clearCookie("refresh_token", { path: "/api/auth" });
      logger.warn("Token refresh for a user that no longer exists", {
        ip: req.ip,
      });
      return next(new CustomError("Refresh token expired or is invalid", 401));
    }

    // Issue new tokens
    const userData = { id: user.id, email: user.email, role: user.role };
    const newAccessToken = jwt.sign(userData, accessTokenSecret, {
      expiresIn: "1h",
    });
    const newRefreshToken = jwt.sign(userData, refreshTokenSecret, {
      expiresIn: "7d",
    });

    // Update refresh token in database
    await prisma.refreshToken.update({
      where: { token: refreshToken },
      data: {
        token: newRefreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    // Update refresh token cookie
    res.cookie("refresh_token", newRefreshToken, {
      ...cookieOptions,
      path: "/api/auth",
    });

    logger.info("Token refreshed successfully", {
      userId: userData.id,
      ip: req.ip,
    });

    res.json({ accessToken: newAccessToken });
  } catch (error) {
    // Clear invalid refresh token cookie
    res.clearCookie("refresh_token", { path: "/api/auth" });

    logger.warn("Refresh failed", {
      ip: req.ip,
      errorName: error.name,
    });

    return next(new CustomError("Refresh failed", 401));
  }
};

exports.registerUser = async (req, res, next) => {
  try {
    const { error, value } = userSchema.validate(req.body);
    if (error) {
      return next(new CustomError("Invalid or missing fields", 400));
    }

    const hashed = await bcrypt.hash(value.password, 10);

    const newUser = {
      name: value.name,
      email: value.email,
      phone: value.phone, // required (and unique) on User; was missing, so every register failed
      password: hashed,
      role: "user",
    };

    const userRecord = await prisma.user.create({
      data: newUser,
    });

    const payload = {
      id: userRecord.id,
      email: userRecord.email,
      role: userRecord.role,
    };

    const accessToken = jwt.sign(payload, accessTokenSecret, {
      expiresIn: "1h",
    });
    const refreshToken = jwt.sign(payload, refreshTokenSecret, {
      expiresIn: "7d",
    });

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: userRecord.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    // Same as login: the refresh token lives only in an httpOnly cookie, never
    // in the body, so page scripts can't read it and a reload stays signed in.
    res.cookie("refresh_token", refreshToken, {
      ...cookieOptions,
      path: "/api/auth",
    });

    const { password, ...safeUser } = userRecord;

    res.status(201).json({
      message: "User created",
      user: safeUser,
      // same shape as login, which is what the client reads
      payload: {
        id: userRecord.id,
        name: userRecord.name,
        email: userRecord.email,
        phone: userRecord.phone,
        role: userRecord.role,
      },
      accessToken,
    });
  } catch (err) {
    if (err.code === "P2002") {
      return next(new CustomError("Email or phone number already in use", 409));
    }
    logger.warn("Register failed", {
      email: req.body?.email,
      ip: req.ip,
    });
    return next(new CustomError("Register failed", 500));
  }
};

exports.logout = async (req, res, next) => {
  try {
    const token = req.cookies.refresh_token;
    if (token) {
      await prisma.refreshToken.delete({ where: { token } }).catch(() => {});

      logger.info("User logout successful", {
        ip: req.ip,
      });
    }

    res.clearCookie("refresh_token", { path: "/api/auth" });

    return res.status(200).json({ message: "Logout successful" });
  } catch (error) {
    logger.error("Logout failed with error", {
      ip: req.ip,
      errorMessage: error.message,
    });
    return next(new CustomError("Logout failed", 500));
  }
};

exports.logoutAll = async (req, res, next) => {
  try {
    const token = req.cookies.refresh_token;
    if (token) {
      const tokenRecord = await prisma.refreshToken.findUnique({
        where: { token },
      });
      if (tokenRecord) {
        await prisma.refreshToken
          .deleteMany({ where: { userId: tokenRecord.userId } })
          .catch(() => {});

        logger.info("User logout-all successful", {
          userId: tokenRecord?.userId,
          ip: req.ip,
        });
      }
    }

    res.clearCookie("refresh_token", { path: "/api/auth" });

    return res.status(200).json({ message: "Logout all successful" });
  } catch (error) {
    logger.error("Logout-all failed with error", {
      ip: req.ip,
      errorMessage: error.message,
    });
    return next(new CustomError("Logout-all failed", 500));
  }
};
