#ifndef REAL_JUGGLE_PHYSICS_H
#define REAL_JUGGLE_PHYSICS_H

#include <stdint.h>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define RJ_EXPORT EMSCRIPTEN_KEEPALIVE
#else
#define RJ_EXPORT
#endif

#ifdef __cplusplus
extern "C" {
#endif

enum GameModeId {
    MODE_FREE_JUGGLE = 0,
    MODE_TIME_CHALLENGE = 1,
    MODE_HIGH_SCORE = 2,
    MODE_TRAINING = 3
};

enum ContactZoneId {
    ZONE_NONE = 0,
    ZONE_LEFT_FOOT = 1,
    ZONE_RIGHT_FOOT = 2,
    ZONE_LEFT_KNEE = 3,
    ZONE_RIGHT_KNEE = 4,
    ZONE_CHEST = 5,
    ZONE_HEAD = 6,
    ZONE_GROUND = 7
};

struct Vec3 {
    double x;
    double y;
    double z;
};

struct PhysicsConfig {
    double gravity;          // m/s^2 (default 9.81)
    double ballRadius;       // meters (FIFA size 5 ~ 0.11m)
    double ballMass;         // kg (FIFA ~ 0.43kg)
    double airDragCoeff;     // quadratic drag multiplier
    double magnusCoeff;      // spin-induced Magnus lift/curve
    double spinDecay;        // angular velocity damping per second
    double groundRestitution;// bounce coefficient on turf
    double groundFriction;   // tangential turf friction
    double footRestitution;  // leather-to-boot bounce
    double arenaRadius;      // pitch boundary radius (meters)
};

struct LimbInput {
    double x;
    double y;
    double z;
    double vx;
    double vy;
    double vz;
    double radius;
    int32_t active;
};

struct PhysicsStateBuffer {
    // Ball linear kinematics (0..5)
    double ballX, ballY, ballZ;
    double velX, velY, velZ;
    // Ball angular velocity (6..8)
    double angVelX, angVelY, angVelZ;
    // Ball orientation quaternion (9..12)
    double quatX, quatY, quatZ, quatW;
    // Player root position (13..15)
    double playerX, playerZ, playerYaw;
    // Telemetry & counters (16..23)
    double lastImpactSpeed;
    double airTime;
    double maxHeightReached;
    double timeRemaining;
    int32_t touches;
    int32_t groundBounces;
    int32_t lastContactZone;
    int32_t gameOverFlag;
    int32_t activeMode;
    int32_t comboMultiplier;
};

RJ_EXPORT void rj_init_physics(int32_t mode);
RJ_EXPORT void rj_reset_ball(double startX, double startY, double startZ);
RJ_EXPORT void rj_set_player_pose(double px, double pz, double yaw);
RJ_EXPORT void rj_set_limb_collider(int32_t zoneId, double x, double y, double z,
                                    double vx, double vy, double vz,
                                    double radius, int32_t active);
RJ_EXPORT void rj_apply_kick_impulse(int32_t zoneId, double dirX, double dirY, double dirZ,
                                     double spinX, double spinY, double spinZ);
RJ_EXPORT void rj_step_physics(double dt);
RJ_EXPORT double* rj_get_state_ptr(void);
RJ_EXPORT int32_t rj_get_touches(void);
RJ_EXPORT int32_t rj_is_game_over(void);
RJ_EXPORT int32_t rj_get_last_contact_zone(void);

#ifdef __cplusplus
}
#endif

#endif // REAL_JUGGLE_PHYSICS_H
