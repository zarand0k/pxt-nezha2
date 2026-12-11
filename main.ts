
//% color=#ff0011  icon="\uf06d" block="Nezha Pro motors" blockId="nezhaV2"
namespace nezhaV2 {

    export enum MovementDirection {
        //% block="clockwise"
        CW = 1,
        //% block="counterclockwise"
        CCW = 2
    }
    export enum ServoMotionMode {
        //% block="clockwise"
        CW = 2,
        //% block="counterclockwise"
        CCW = 3,
        //% block="by shortest path"
        ShortPath = 1
    }

    export enum DelayMode {
        //% block="wait until done"
        AutoDelayStatus = 1,
        //% block="don't wait"
        NoDelay = 0
    }
    export enum SportsMode {
        //% block="degrees"
        Degree = 2,
        //% block="turns"
        Circle = 1,
        //% block="seconds"
        Second = 3
    }


    export enum VerticalDirection {
        //% block="forward"
        Up = 1,
        //% block="backward"
        Down = 2
    }

    export enum DistanceAndAngleUnit {
        //% block="degrees"
        Degree = 2,
        //% block="turns"
        Circle = 1,
        //% block="seconds"
        Second = 3,
        //% block="cm"
        cm = 4,
        //% block="inch"
        inch = 5
    }

    export enum MotorPosition {
        //% block="M1"
        M1 = 1,
        //% block="M2"
        M2 = 2,
        //% block="M3"
        M3 = 3,
        //% block="M4"
        M4 = 4
    }

    let i2cAddr: number = 0x10;
    let servoSpeedGlobal = 900
    // Relative angle value (used for relative angle zeroing function)
    let relativeAngularArr = [0, 0, 0, 0];
    // Combo block variables
    let motorLeftGlobal = 0
    let motorRightGlobal = 0
    // Direction of rotation of each motor that moves the robot forward
    let leftPositiveDir = MovementDirection.CCW
    let rightPositiveDir = MovementDirection.CW
    let degreeToDistance = 0
    let trackWidth = 0

    export function delayMs(ms: number): void {
        let time = input.runningTime() + ms
        while (time >= input.runningTime()) {

        }
    }

    export function motorDelay(value: number, motorFunction: SportsMode) {
        let delayTime = 0;
        if (value == 0 || servoSpeedGlobal == 0) {
            return;
        } else if (motorFunction == SportsMode.Circle) {
            delayTime = value * 360000.0 / servoSpeedGlobal + 500;
        } else if (motorFunction == SportsMode.Second) {
            delayTime = (value * 1000);
        } else if (motorFunction == SportsMode.Degree) {
            delayTime = value * 1000.0 / servoSpeedGlobal + 500;
        }
        basic.pause(delayTime);

    }

    /**
    * Turn one motor by the given amount (degrees, turns or seconds) from where it is now.
    * @param speed speed in percent, eg: 50
    * @param value how far to turn, eg: 90
    */
    //% group="Single motor"
    //% block="motor %motor at speed %speed\\% turn %direction by %value %mode || %isDelay"
    //% inlineInputMode=inline
    //% speed.min=0  speed.max=100
    //% weight=407 
    export function move(motor: MotorPosition, speed: number, direction: MovementDirection, value: number, mode: SportsMode, isDelay: DelayMode = DelayMode.AutoDelayStatus): void {
        if (speed <= 0 || value <= 0) {
            // Speed and run value cannot be less than or equal to 0
            return;
        }
        setServoSpeed(speed);
        __move(motor, direction, value, mode);
        if (isDelay) {
            motorDelay(value, mode);
        }
    }

    export function __move(motor: MotorPosition, direction: MovementDirection, value: number, mode: SportsMode): void {

        let buf = pins.createBuffer(8);
        buf[0] = 0xFF;
        buf[1] = 0xF9;
        buf[2] = motor;
        buf[3] = direction;
        buf[4] = 0x70;
        buf[5] = (value >> 8) & 0XFF;
        buf[6] = mode;
        buf[7] = (value >> 0) & 0XFF;
        pins.i2cWriteBuffer(i2cAddr, buf);

    }

    /**
    * Turn one motor to a position (0-359 degrees) measured from its zero position.
    * Zero is where the motor stood when the board was powered on (or after the "return to zero position" block).
    * Calling it again with the same angle does not move the motor. The speed is respected.
    * @param speed speed in percent, eg: 50
    * @param angle target position in degrees, eg: 90
    */
    //% group="Single motor"
    //% weight=406
    //% block="motor %motor turn %turnMode to position %angle ° at speed %speed\\% || %isDelay"
    //% angle.min=0 angle.max=359
    //% speed.min=0 speed.max=100 speed.defl=50
    //% inlineInputMode=inline
    export function moveToAbsAngle(motor: MotorPosition, turnMode: ServoMotionMode, angle: number, speed: number, isDelay: DelayMode = DelayMode.AutoDelayStatus): void {
        if (speed <= 0) {
            return;
        }
        if (speed > 100) {
            speed = 100;
        }
        angle = ((angle % 360) + 360) % 360;
        // Clockwise rotation increases the absolute angle. Distance to travel clockwise (0..360):
        let cwDistance = ((angle - readAbsAngle(motor)) % 360 + 360) % 360;
        let direction = MovementDirection.CW;
        let distance = cwDistance;
        if (turnMode == ServoMotionMode.CCW || (turnMode == ServoMotionMode.ShortPath && cwDistance > 180)) {
            direction = MovementDirection.CCW;
            distance = 360 - cwDistance;
        }
        distance = Math.round(distance);
        if (distance <= 0 || distance >= 360) {
            return; // already at the target position
        }
        setServoSpeed(speed);
        __move(motor, direction, distance, SportsMode.Degree);
        if (isDelay) {
            // Wait until the motor reaches the position; never longer than the move should take
            let timeout = input.runningTime() + distance * 1000 / servoSpeedGlobal + 1000;
            basic.pause(50);
            while (input.runningTime() < timeout) {
                let diff = Math.abs(angle - readAbsAngle(motor));
                if (Math.min(diff, 360 - diff) <= 3) {
                    break;
                }
                basic.pause(20);
            }
        }
    }

    /**
    * Stop one motor.
    */
    //% group="Single motor"
    //% weight=404
    //% block="stop motor %motor"
    export function stop(motor: MotorPosition): void {
        let buf = pins.createBuffer(8)
        buf[0] = 0xFF;
        buf[1] = 0xF9;
        buf[2] = motor;
        buf[3] = 0x00;
        buf[4] = 0x5F;
        buf[5] = 0x00;
        buf[6] = 0xF5;
        buf[7] = 0x00;
        pins.i2cWriteBuffer(i2cAddr, buf);
    }

    export function __start(motor: MotorPosition, direction: MovementDirection, speed: number): void {
        let buf = pins.createBuffer(8)
        buf[0] = 0xFF;
        buf[1] = 0xF9;
        buf[2] = motor;
        buf[3] = direction;
        buf[4] = 0x60;
        buf[5] = Math.floor(speed);
        buf[6] = 0xF5;
        buf[7] = 0x00;
        pins.i2cWriteBuffer(i2cAddr, buf);
    }

    /**
    * Start one motor and keep it running. Positive speed turns clockwise, negative counterclockwise.
    * @param speed speed in percent from -100 to 100, eg: 50
    */
    //% group="Single motor"
    //% weight=403
    //% block="run motor %motor at speed %speed\\%"
    //% speed.min=-100  speed.max=100
    export function start(motor: MotorPosition, speed: number): void {
        if (speed < -100) {
            speed = -100
        } else if (speed > 100) {
            speed = 100
        }
        let direction = speed > 0 ? MovementDirection.CW : MovementDirection.CCW
        __start(motor, direction, Math.abs(speed))
    }

    export function readAngle(motor: MotorPosition): number {
        delayMs(4)
        let buf = pins.createBuffer(8);
        buf[0] = 0xFF;
        buf[1] = 0xF9;
        buf[2] = motor;
        buf[3] = 0x00;
        buf[4] = 0x46;
        buf[5] = 0x00;
        buf[6] = 0xF5;
        buf[7] = 0x00;
        pins.i2cWriteBuffer(i2cAddr, buf);
        delayMs(4)
        let arr = pins.i2cReadBuffer(i2cAddr, 4);
        return (arr[3] << 24) | (arr[2] << 16) | (arr[1] << 8) | (arr[0]);
    }

    /**
    * Position of the motor in degrees (0-359) from its zero position.
    * Zero is where the motor stood when the board was powered on (or after the "return to zero position" block).
    */
    //% group="Single motor"
    //% weight=402
    //% block="motor %motor position (0-359°)"
    export function readAbsAngle(motor: MotorPosition): number {
        let position = readAngle(motor)
        while (position < 0) {
            position += 3600;
        }
        return (position % 3600) * 0.1;
    }

    /**
    * Angle the motor has turned since its relative zero was set (can be more than 360 or negative).
    */
    //% group="Single motor"
    //% weight=402
    //% block="motor %motor angle since relative zero (°)"
    export function readRelAngle(motor: MotorPosition): number {
        return (readAngle(motor) - relativeAngularArr[motor - 1]) * 0.1;
    }

    /**
    * Current speed of the motor in turns per second.
    */
    //% group="Single motor"
    //% weight=400
    //% block="motor %motor speed (turns/s)"
    export function readSpeed(motor: MotorPosition): number {
        delayMs(4)
        let buf = pins.createBuffer(8)
        buf[0] = 0xFF;
        buf[1] = 0xF9;
        buf[2] = motor;
        buf[3] = 0x00;
        buf[4] = 0x47;
        buf[5] = 0x00;
        buf[6] = 0xF5;
        buf[7] = 0x00;
        pins.i2cWriteBuffer(i2cAddr, buf);
        delayMs(4)
        let arr = pins.i2cReadBuffer(i2cAddr, 2);
        let retData = (arr[1] << 8) | (arr[0]);
        return Math.floor(retData / 3.6) * 0.01;
    }

    /**
    * Turn the motor back to its zero position (where it stood when the board was powered on) and set the angle readings to 0.
    */
    //% group="Single motor"
    //% weight=399
    //% block="motor %motor return to zero position"
    export function reset(motor: MotorPosition): void {
        let buf = pins.createBuffer(8)
        buf[0] = 0xFF;
        buf[1] = 0xF9;
        buf[2] = motor;
        buf[3] = 0x00;
        buf[4] = 0x1D;
        buf[5] = 0x00;
        buf[6] = 0xF5;
        buf[7] = 0x00;
        pins.i2cWriteBuffer(i2cAddr, buf);
        relativeAngularArr[motor - 1] = 0;
        motorDelay(1, SportsMode.Second)
    }

    /**
    * Set the relative angle of the motor to 0 at its current position.
    */
    //% group="Single motor"
    //% weight=399
    //% block="motor %motor set relative angle to 0"
    export function resetRelAngleValue(motor: MotorPosition) {
        relativeAngularArr[motor - 1] = readAngle(motor);
    }

    export function setServoSpeed(speed: number): void {
        if (speed < 0) speed = 0;
        speed *= 9;
        servoSpeedGlobal = speed;
        let buf = pins.createBuffer(8)
        buf[0] = 0xFF;
        buf[1] = 0xF9;
        buf[2] = 0x00;
        buf[3] = 0x00;
        buf[4] = 0x77;
        buf[5] = (speed >> 8) & 0XFF;
        buf[6] = 0x00;
        buf[7] = (speed >> 0) & 0XFF;
        pins.i2cWriteBuffer(i2cAddr, buf);

    }

    /**
    * Set which motors drive the robot. Optionally set which way each motor turns to move the robot forward
    * (like Direction in PyBricks), the wheel diameter and the axle track (distance between the wheels) in cm.
    * @param wheelDiameter wheel diameter in cm, eg: 5.6
    * @param axleTrack distance between the centers of the wheels in cm, eg: 11
    */
    //% group="Robot drive"
    //% weight=410
    //% block="robot: left motor %motor_l right motor %motor_r || left forward = %dir_l right forward = %dir_r wheel diameter %wheelDiameter cm axle track %axleTrack cm"
    //% dir_l.defl=MovementDirection.CCW dir_r.defl=MovementDirection.CW
    //% wheelDiameter.min=0 axleTrack.min=0
    //% inlineInputMode=inline
    export function setComboMotor(motor_l: MotorPosition, motor_r: MotorPosition,
        dir_l: MovementDirection = MovementDirection.CCW,
        dir_r: MovementDirection = MovementDirection.CW,
        wheelDiameter: number = 0,
        axleTrack: number = 0): void {
        motorLeftGlobal = motor_l;
        motorRightGlobal = motor_r;
        leftPositiveDir = dir_l;
        rightPositiveDir = dir_r;
        if (wheelDiameter > 0) {
            degreeToDistance = wheelDiameter * Math.PI;
        }
        if (axleTrack > 0) {
            trackWidth = axleTrack;
        }
    }

    // Rotation direction of a wheel's motor for moving forward (or backward)
    function wheelDir(positiveDir: MovementDirection, forward: boolean): MovementDirection {
        if (forward) {
            return positiveDir;
        }
        return positiveDir == MovementDirection.CW ? MovementDirection.CCW : MovementDirection.CW;
    }

    /**
    * Start driving straight forward or backward and keep driving.
    * @param speed speed in percent, eg: 50
    */
    //% group="Robot drive"
    //% weight=409
    //% block="drive at speed %speed\\% %direction"
    //% speed.min=0  speed.max=100
    export function comboRun(speed: number, direction: VerticalDirection): void {
        if (speed < 0) {
            speed = 0;
        } else if (speed > 100) {
            speed = 100;
        }
        let forward = direction == VerticalDirection.Up;
        __start(motorLeftGlobal, wheelDir(leftPositiveDir, forward), speed);
        __start(motorRightGlobal, wheelDir(rightPositiveDir, forward), speed);
    }


    /**
    * Stop both wheels of the robot.
    */
    //% group="Robot drive"
    //% weight=406
    //% block="stop driving"
    export function comboStop(): void {
        stop(motorLeftGlobal)
        stop(motorRightGlobal)
    }

    /**
    * Drive straight forward or backward by the given distance and wait until done.
    * Distance in cm needs the wheel diameter set in the robot block.
    * @param speed speed in percent, eg: 50
    * @param value distance, eg: 20
    */
    //% group="Robot drive"
    //% weight=403
    //% block="drive at speed %speed\\% %direction by %value %unit"
    //% speed.min=0  speed.max=100
    //% inlineInputMode=inline
    export function comboMove(speed: number, direction: VerticalDirection, value: number, unit: DistanceAndAngleUnit): void {
        if (speed <= 0) {
            return;
        }
        setServoSpeed(speed)
        let mode;
        switch (unit) {
            case DistanceAndAngleUnit.Circle:
                mode = SportsMode.Circle;
                break;
            case DistanceAndAngleUnit.Degree:
                mode = SportsMode.Degree;
                break;
            case DistanceAndAngleUnit.Second:
                mode = SportsMode.Second;
                break;
            case DistanceAndAngleUnit.cm:
                value = 360 * value / degreeToDistance
                mode = SportsMode.Degree;
                break;
            case DistanceAndAngleUnit.inch:
                value = 360 * value * 2.54 / degreeToDistance
                mode = SportsMode.Degree;
                break;
        }
        let forward = direction == VerticalDirection.Up;
        __move(motorLeftGlobal, wheelDir(leftPositiveDir, forward), value, mode)
        __move(motorRightGlobal, wheelDir(rightPositiveDir, forward), value, mode)
        motorDelay(value, mode);
    }

    // Start a motor; positive speed moves the wheel forward
    function __startSigned(motor: MotorPosition, positiveDir: MovementDirection, speed: number): void {
        if (speed < -100) {
            speed = -100
        } else if (speed > 100) {
            speed = 100
        }
        __start(motor, wheelDir(positiveDir, speed > 0), Math.abs(speed))
    }

    /**
    * Start both wheels with their own speeds and keep driving. Positive speed moves the wheel forward.
    * @param speed_l left wheel speed in percent from -100 to 100, eg: 50
    * @param speed_r right wheel speed in percent from -100 to 100, eg: 50
    */
    //% group="Robot drive"
    //% weight=402
    //% block="drive with left wheel %speed_l\\% right wheel %speed_r\\%"
    //% speed_l.min=-100  speed_l.max=100 speed_r.min=-100  speed_r.max=100
    export function comboStart(speed_l: number, speed_r: number): void {
        __startSigned(motorLeftGlobal, leftPositiveDir, speed_l);
        __startSigned(motorRightGlobal, rightPositiveDir, speed_r);
    }

    /**
    * Turn the robot on the spot and wait until done. Angle in degrees needs the wheel diameter and axle track set in the robot block.
    * @param angle how much to turn, eg: 90
    * @param speed speed in percent, eg: 50
    */
    //% group="Robot drive"
    //% weight=400
    //% block="turn on the spot %direction by %angle %unit at speed %speed\\%"
    //% speed.min=0 speed.max=100
    //% inlineInputMode=inline
    export function comboTurn(direction: MovementDirection, angle: number, unit: DistanceAndAngleUnit, speed: number): void {
        if (speed <= 0) {
            return;
        }
        setServoSpeed(speed);

        let value = 0;
        let mode = SportsMode.Degree;

        // Calculate the required wheel travel distance for the turn
        // Arc length = (Angle / 360) * (PI * TrackWidth)
        // We need to convert this distance to degrees of wheel rotation

        // First convert input angle to degrees if needed
        let angleInDegrees = 0;
        switch (unit) {
            case DistanceAndAngleUnit.Circle:
                angleInDegrees = angle * 360;
                break;
            case DistanceAndAngleUnit.Degree:
                angleInDegrees = angle;
                break;
            case DistanceAndAngleUnit.Second:
                // For seconds, we just run for that time
                mode = SportsMode.Second;
                value = angle;
                break;
            default:
                // For distance units (cm, inch), we treat it as an angle? 
                // The requirement says "turn on spot by a given angle". 
                // If the user passes cm/inch, it's ambiguous. 
                // Let's assume the user might pass arc length? 
                // Or maybe we should just restrict the unit to Angle units?
                // The enum DistanceAndAngleUnit includes cm/inch.
                // If cm/inch is passed, let's assume it's the arc length to turn.
                let arcLength = 0;
                if (unit == DistanceAndAngleUnit.cm) {
                    arcLength = angle;
                } else if (unit == DistanceAndAngleUnit.inch) {
                    arcLength = angle * 2.54;
                }

                if (arcLength > 0) {
                    // Convert arc length to wheel degrees
                    // degreeToDistance is the wheel circumference (set in setComboMotor)
                    // degrees = distance * 360 / circumference

                    if (degreeToDistance > 0) {
                        value = 360 * arcLength / degreeToDistance;
                    } else {
                        value = 0;
                    }
                    mode = SportsMode.Degree;
                }
                break;
        }

        if (mode == SportsMode.Degree && angleInDegrees > 0) {
            // Calculate arc length for the turn
            let arcLength = (angleInDegrees / 360) * Math.PI * trackWidth;
            // Convert arc length to wheel degrees
            if (degreeToDistance > 0) {
                value = 360 * arcLength / degreeToDistance;
            } else {
                value = 0;
            }
        }

        if (mode == SportsMode.Second) {
            // Already set value and mode
        } else if (value <= 0) {
            return;
        }

        if (direction == MovementDirection.CW) {
            // Turn Clockwise: Left wheel forward, Right wheel backward
            __move(motorLeftGlobal, wheelDir(leftPositiveDir, true), value, mode);
            __move(motorRightGlobal, wheelDir(rightPositiveDir, false), value, mode);
        } else {
            // Turn Counter-Clockwise: Left wheel backward, Right wheel forward
            __move(motorLeftGlobal, wheelDir(leftPositiveDir, false), value, mode);
            __move(motorRightGlobal, wheelDir(rightPositiveDir, true), value, mode);
        }
        motorDelay(value, mode);
    }

    /**
    * Firmware version of the Nezha board.
    */
    //% group="Other"
    //% weight=320
    //% block="Nezha firmware version"
    export function readVersion(): string {
        let buf = pins.createBuffer(8);
        buf[0] = 0xFF;
        buf[1] = 0xF9;
        buf[2] = 0x00;
        buf[3] = 0x00;
        buf[4] = 0x88;
        buf[5] = 0x00;
        buf[6] = 0x00;
        buf[7] = 0x00;
        pins.i2cWriteBuffer(i2cAddr, buf);
        let version = pins.i2cReadBuffer(i2cAddr, 3);
        return `V ${version[0]}.${version[1]}.${version[2]}`;
    }
}
