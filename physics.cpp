#include "physics.h"
#include <cmath>
#include <algorithm>

namespace {

inline double dot3(const Vec3& a, const Vec3& b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}

inline Vec3 cross3(const Vec3& a, const Vec3& b) {
    return {
        a.y * b.z - a.z * b.y,
        a.z * b.x - a.x * b.z,
        a.x * b.y - a.y * b.x
    };
}

inline double len3(const Vec3& v) {
    return std::sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

inline Vec3 normalize3(const Vec3& v) {
    double l = len3(v);
    if (l < 1e-8) return {0.0, 1.0, 0.0};
    return {v.x / l, v.y / l, v.z / l};
}

PhysicsConfig g_cfg = {
    9.81,   // gravity
    0.115,  // ballRadius (meters)
    0.43,   // ballMass (kg)
    0.024,  // airDragCoeff (1/2 * rho * Cd * A / m)
    0.0042, // magnusCoeff
    0.45,   // spinDecay
    0.68,   // groundRestitution
    0.84,   // groundFriction
    0.78,   // footRestitution
    9.5     // arenaRadius
};

PhysicsStateBuffer g_state = {};
LimbInput g_limbs[7] = {}; // indices 1..6 map to ContactZoneId

void integrateQuaternion(double wx, double wy, double wz, double dt) {
    double qx = g_state.quatX;
    double qy = g_state.quatY;
    double qz = g_state.quatZ;
    double qw = g_state.quatW;

    double halfDt = 0.5 * dt;
    double nx = qx + halfDt * ( wx * qw + wy * qz - wz * qy);
    double ny = qy + halfDt * ( wy * qw + wz * qx - wx * qz);
    double nz = qz + halfDt * ( wz * qw + wx * qy - wy * qx);
    double nw = qw + halfDt * (-wx * qx - wy * qy - wz * qz);

    double invLen = 1.0 / std::sqrt(nx * nx + ny * ny + nz * nz + nw * nw + 1e-16);
    g_state.quatX = nx * invLen;
    g_state.quatY = ny * invLen;
    g_state.quatZ = nz * invLen;
    g_state.quatW = nw * invLen;
}

void resolveLimbCollision(int32_t zoneId, const LimbInput& limb) {
    if (!limb.active) return;

    double dx = g_state.ballX - limb.x;
    double dy = g_state.ballY - limb.y;
    double dz = g_state.ballZ - limb.z;
    double distSq = dx * dx + dy * dy + dz * dz;
    double minDist = g_cfg.ballRadius + limb.radius;

    if (distSq >= minDist * minDist) return;

    double dist = std::sqrt(distSq);
    Vec3 normal = (dist > 1e-6) ? Vec3{dx / dist, dy / dist, dz / dist} : Vec3{0.0, 1.0, 0.0};

    // Push ball outside collider surface
    double penetration = minDist - dist;
    g_state.ballX += normal.x * penetration;
    g_state.ballY += normal.y * penetration;
    g_state.ballZ += normal.z * penetration;

    // Relative velocity of ball wrt limb
    Vec3 relVel = {
        g_state.velX - limb.vx,
        g_state.velY - limb.vy,
        g_state.velZ - limb.vz
    };

    double relNormalSpeed = dot3(relVel, normal);
    if (relNormalSpeed < 0.0) {
        double restitution = (zoneId == ZONE_HEAD || zoneId == ZONE_CHEST) ? 0.62 : g_cfg.footRestitution;
        double impulseMag = -(1.0 + restitution) * relNormalSpeed;

        // Add subtle upward assist when foot strikes upward so juggling feels responsive & natural
        double liftBonus = (limb.vy > 0.2) ? (limb.vy * 0.22) : 0.0;

        g_state.velX += normal.x * impulseMag + limb.vx * 0.14;
        g_state.velY += normal.y * impulseMag + liftBonus;
        g_state.velZ += normal.z * impulseMag + limb.vz * 0.14;

        // Tangential slip induces realistic topspin / backspin
        Vec3 tangVel = {
            relVel.x - relNormalSpeed * normal.x,
            relVel.y - relNormalSpeed * normal.y,
            relVel.z - relNormalSpeed * normal.z
        };
        Vec3 spinImpulse = cross3(normal, tangVel);
        g_state.angVelX += spinImpulse.x * 11.5;
        g_state.angVelY += spinImpulse.y * 11.5;
        g_state.angVelZ += spinImpulse.z * 11.5;

        g_state.lastImpactSpeed = std::abs(relNormalSpeed);
        g_state.lastContactZone = zoneId;
        g_state.touches += 1;
        g_state.comboMultiplier = 1 + (g_state.touches / 10);
    }
}

void stepSubFrame(double dt) {
    if (g_state.gameOverFlag) return;

    // 1. Aerodynamic Forces: Gravity + Quadratic Air Drag + Magnus Spin Effect
    Vec3 vel = {g_state.velX, g_state.velY, g_state.velZ};
    double speed = len3(vel);

    Vec3 accel = {0.0, -g_cfg.gravity, 0.0};

    // Air resistance: F_drag = -k * |v| * v
    if (speed > 1e-5) {
        double dragFactor = -g_cfg.airDragCoeff * speed;
        accel.x += vel.x * dragFactor;
        accel.y += vel.y * dragFactor;
        accel.z += vel.z * dragFactor;
    }

    // Magnus effect: F_magnus = k_m * (omega x v)
    Vec3 omega = {g_state.angVelX, g_state.angVelY, g_state.angVelZ};
    Vec3 magnus = cross3(omega, vel);
    accel.x += magnus.x * g_cfg.magnusCoeff;
    accel.y += magnus.y * g_cfg.magnusCoeff;
    accel.z += magnus.z * g_cfg.magnusCoeff;

    // Semi-implicit Euler integration
    g_state.velX += accel.x * dt;
    g_state.velY += accel.y * dt;
    g_state.velZ += accel.z * dt;

    g_state.ballX += g_state.velX * dt;
    g_state.ballY += g_state.velY * dt;
    g_state.ballZ += g_state.velZ * dt;

    // Spin decay in air
    double spinDamp = std::exp(-g_cfg.spinDecay * dt);
    g_state.angVelX *= spinDamp;
    g_state.angVelY *= spinDamp;
    g_state.angVelZ *= spinDamp;
    integrateQuaternion(g_state.angVelX, g_state.angVelY, g_state.angVelZ, dt);

    if (g_state.ballY > g_state.maxHeightReached) {
        g_state.maxHeightReached = g_state.ballY;
    }
    if (g_state.ballY > g_cfg.ballRadius + 0.02) {
        g_state.airTime += dt;
    }

    // 2. Limb-to-ball collision detection (Feet, Knees, Chest, Head)
    for (int32_t z = ZONE_LEFT_FOOT; z <= ZONE_HEAD; ++z) {
        resolveLimbCollision(z, g_limbs[z]);
    }

    // 3. Soft pitch perimeter containment so ball stays inside playable zone
    double radialDist = std::sqrt(g_state.ballX * g_state.ballX + g_state.ballZ * g_state.ballZ);
    if (radialDist > g_cfg.arenaRadius) {
        double nx = g_state.ballX / radialDist;
        double nz = g_state.ballZ / radialDist;
        g_state.ballX = nx * g_cfg.arenaRadius;
        g_state.ballZ = nz * g_cfg.arenaRadius;
        double vn = g_state.velX * nx + g_state.velZ * nz;
        if (vn > 0.0) {
            g_state.velX -= 1.65 * vn * nx;
            g_state.velZ -= 1.65 * vn * nz;
        }
    }

    // 4. Ground collision & bounce physics
    if (g_state.ballY <= g_cfg.ballRadius) {
        double impactVy = -g_state.velY;
        g_state.ballY = g_cfg.ballRadius;

        if (impactVy > 0.25) {
            g_state.velY = impactVy * g_cfg.groundRestitution;
            g_state.lastImpactSpeed = impactVy;
        } else {
            g_state.velY = 0.0;
        }

        // Tangential turf friction + rolling spin coupling
        g_state.velX *= g_cfg.groundFriction;
        g_state.velZ *= g_cfg.groundFriction;
        g_state.angVelX = g_state.velZ / g_cfg.ballRadius;
        g_state.angVelZ = -g_state.velX / g_cfg.ballRadius;
        g_state.angVelY *= 0.85;

        g_state.lastContactZone = ZONE_GROUND;
        g_state.groundBounces += 1;

        if (g_state.activeMode == MODE_TRAINING) {
            // In Training Mode, ball bounces freely without ending the session
            if (g_state.touches > 0 && impactVy > 0.8) {
                g_state.touches = 0;
                g_state.comboMultiplier = 1;
            }
        } else {
            // Any drop after gameplay begins ends the juggle run
            if (g_state.touches > 0 || g_state.airTime > 0.35) {
                g_state.gameOverFlag = 1;
            }
        }
    }
}

} // namespace

extern "C" {

RJ_EXPORT void rj_init_physics(int32_t mode) {
    g_state = {};
    g_state.activeMode = mode;
    g_state.quatW = 1.0;
    g_state.comboMultiplier = 1;
    g_state.timeRemaining = (mode == MODE_TIME_CHALLENGE) ? 60.0 : 0.0;
    for (int i = 0; i < 7; ++i) {
        g_limbs[i] = {};
    }
    rj_reset_ball(0.0, 1.35, 0.42);
}

RJ_EXPORT void rj_reset_ball(double startX, double startY, double startZ) {
    g_state.ballX = startX;
    g_state.ballY = startY;
    g_state.ballZ = startZ;
    g_state.velX = 0.0;
    g_state.velY = 0.8;
    g_state.velZ = 0.0;
    g_state.angVelX = 0.0;
    g_state.angVelY = 0.0;
    g_state.angVelZ = 0.0;
    g_state.quatX = 0.0;
    g_state.quatY = 0.0;
    g_state.quatZ = 0.0;
    g_state.quatW = 1.0;
    g_state.lastImpactSpeed = 0.0;
    g_state.airTime = 0.0;
    g_state.maxHeightReached = startY;
    g_state.touches = 0;
    g_state.groundBounces = 0;
    g_state.lastContactZone = ZONE_NONE;
    g_state.gameOverFlag = 0;
    g_state.comboMultiplier = 1;
    if (g_state.activeMode == MODE_TIME_CHALLENGE) {
        g_state.timeRemaining = 60.0;
    }
}

RJ_EXPORT void rj_set_player_pose(double px, double pz, double yaw) {
    g_state.playerX = px;
    g_state.playerZ = pz;
    g_state.playerYaw = yaw;
}

RJ_EXPORT void rj_set_limb_collider(int32_t zoneId, double x, double y, double z,
                                    double vx, double vy, double vz,
                                    double radius, int32_t active) {
    if (zoneId < 1 || zoneId > 6) return;
    g_limbs[zoneId] = {x, y, z, vx, vy, vz, radius, active};
}

RJ_EXPORT void rj_apply_kick_impulse(int32_t zoneId, double dirX, double dirY, double dirZ,
                                     double spinX, double spinY, double spinZ) {
    if (g_state.gameOverFlag) return;
    g_state.velX = dirX;
    g_state.velY = dirY;
    g_state.velZ = dirZ;
    g_state.angVelX = spinX;
    g_state.angVelY = spinY;
    g_state.angVelZ = spinZ;
    g_state.lastImpactSpeed = std::sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ);
    g_state.lastContactZone = zoneId;
    g_state.touches += 1;
    g_state.comboMultiplier = 1 + (g_state.touches / 10);
}

RJ_EXPORT void rj_step_physics(double dt) {
    double clampedDt = std::min(std::max(dt, 0.0), 0.05);
    if (clampedDt <= 0.0 || g_state.gameOverFlag) return;

    if (g_state.activeMode == MODE_TIME_CHALLENGE) {
        g_state.timeRemaining -= clampedDt;
        if (g_state.timeRemaining <= 0.0) {
            g_state.timeRemaining = 0.0;
            g_state.gameOverFlag = 1;
            return;
        }
    }

    // 4 sub-steps for high-precision foot-to-ball collision without tunneling
    const int subSteps = 4;
    const double subDt = clampedDt / static_cast<double>(subSteps);
    for (int i = 0; i < subSteps; ++i) {
        stepSubFrame(subDt);
    }
}

RJ_EXPORT double* rj_get_state_ptr(void) {
    return &g_state.ballX;
}

RJ_EXPORT int32_t rj_get_touches(void) {
    return g_state.touches;
}

RJ_EXPORT int32_t rj_is_game_over(void) {
    return g_state.gameOverFlag;
}

RJ_EXPORT int32_t rj_get_last_contact_zone(void) {
    return g_state.lastContactZone;
}

} // extern "C"
