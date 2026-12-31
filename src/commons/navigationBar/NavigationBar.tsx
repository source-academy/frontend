import {
  Alignment,
  Button,
  Classes,
  FocusStyleManager,
  Icon,
  Navbar,
  NavbarDivider,
  NavbarGroup,
  NavbarHeading,
  Popover,
  Position,
} from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import classNames from 'classnames';
import { useMemo } from 'react';
import { type Location, NavLink, useLocation, useMatch } from 'react-router';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { useResponsive } from 'src/commons/hooks/useResponsive';
import { useSession } from 'src/commons/hooks/useSession';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import classes from 'src/styles/NavigationBar.module.scss';

import { offersNoLanguage, offersTextbook } from '../../features/directory/courseLanguages';
import TextbookNavigationBar from '../../features/textbook/navigationBar/TextbookNavigationBar';
import { textbookAt, textbookRoutes } from '../../features/textbook/textbooks';
import Dropdown from '../dropdown/Dropdown';
import Constants from '../utils/Constants';
import MobileHamburger from './MobileHamburger';
import type { NavbarEntryInfo } from './NavigationBarTypes';
import AcademyNavigationBar from './subcomponents/AcademyNavigationBar';
import {
  assessmentTypesToNavlinkInfo,
  getAcademyNavbarRightInfo,
} from './subcomponents/academyNavigationBarUtils';
import DesktopNavLink from './subcomponents/DesktopNavLink';
import NavigationBarLangSelectButton from './subcomponents/NavigationBarLangSelectButton';

/** The textbook that is being read, whose pages have a navigation bar of their own. */
function useCurrentTextbook() {
  const slug = useMatch('/:textbook/:section?')?.params.textbook;
  return useAppSelector(s => textbookAt(s.languageDirectory.languages, `/${slug}`));
}

function useSecondaryNavbarType() {
  const isPlayground = useMatch('/playground/*');
  const isContributors = useMatch('/contributors');
  const isAchievements = useMatch(`${coursePaths(':courseId').achievements}/*`);
  const isLeaderboard = useMatch(`${coursePaths(':courseId').leaderboard}/*`);

  const isHidden = isPlayground || isContributors || isAchievements || isLeaderboard;

  return isHidden ? 'hidden' : 'academy';
}

function NavigationBar() {
  const { isMobileBreakpoint } = useResponsive();
  const location = useLocation();
  const {
    isLoggedIn,
    isEnrolledInACourse,
    role,
    courseId,
    courseShortName,
    enableAchievements,
    enableOverallLeaderboard,
    enableContestLeaderboard,
    assessmentConfigurations,
  } = useSession();
  const assessmentTypes = useMemo(
    () => assessmentConfigurations?.map(c => c.type),
    [assessmentConfigurations],
  );

  FocusStyleManager.onlyShowFocusOnTabs();

  const fullAcademyNavbarLeftAssessmentsInfo: NavbarEntryInfo[] = useMemo(
    () =>
      assessmentTypesToNavlinkInfo({
        assessmentTypes,
        courseId,
        isEnrolledInACourse,
      }),
    [assessmentTypes, courseId, isEnrolledInACourse],
  );

  const selectedLanguage = useAppSelector(s => {
    const id = s.languageDirectory.selectedLanguageId;
    return id ? s.languageDirectory.languageMap[id] : null;
  });
  const languages = useAppSelector(s => s.languageDirectory.languages);
  const languageConfig = useAppSelector(s => s.session.languageConfig);
  // A language has a textbook button only if it defines a textbook.
  const textbookEntries: NavbarEntryInfo[] = useMemo(
    () =>
      selectedLanguage?.textbook && offersTextbook(selectedLanguage.id, languageConfig)
        ? [
            {
              to: selectedLanguage.textbook.route,
              icon: IconNames.BOOK,
              text: selectedLanguage.textbook.name,
            },
          ]
        : [],
    [selectedLanguage, languageConfig],
  );

  const fullAcademyNavbarLeftCommonInfo: NavbarEntryInfo[] = useMemo(() => {
    const playground = {
      to: '/playground',
      icon: IconNames.CODE,
      text: 'Playground',
      disabled: !isEnrolledInACourse,
    };
    return [
      ...(offersNoLanguage(languageConfig) ? [] : [playground]),
      ...textbookEntries.map(entry => ({ ...entry, disabled: !isLoggedIn })),
      {
        to: coursePaths(courseId).achievements,
        icon: IconNames.MOUNTAIN,
        text: 'Achievements',
        disabled: !(isEnrolledInACourse && enableAchievements),
      },
      {
        to: coursePaths(courseId).leaderboard,
        icon: IconNames.TIMELINE_BAR_CHART,
        text: 'Leaderboard',
        disabled: !(isEnrolledInACourse && (enableContestLeaderboard || enableOverallLeaderboard)),
      },
    ];
  }, [
    courseId,
    isEnrolledInACourse,
    isLoggedIn,
    enableAchievements,
    enableContestLeaderboard,
    enableOverallLeaderboard,
    textbookEntries,
    languageConfig,
  ]);

  const fullAcademyMobileNavbarLeftAdditionalInfo = useMemo(
    () => getAcademyNavbarRightInfo({ isEnrolledInACourse, courseId, role }),
    [isEnrolledInACourse, courseId, role],
  );

  const fullAcademyMobileNavbarLeftInfoWithAssessments: NavbarEntryInfo[] = useMemo(() => {
    return [
      ...fullAcademyNavbarLeftAssessmentsInfo,
      ...fullAcademyNavbarLeftCommonInfo,
      ...fullAcademyMobileNavbarLeftAdditionalInfo,
    ];
  }, [
    fullAcademyNavbarLeftAssessmentsInfo,
    fullAcademyNavbarLeftCommonInfo,
    fullAcademyMobileNavbarLeftAdditionalInfo,
  ]);

  const playgroundOnlyNavbarLeftInfo: NavbarEntryInfo[] = [
    { to: '/playground', icon: IconNames.CODE, text: 'Playground' },
    ...textbookEntries,
  ];

  const renderPlaygroundOnlyNavbarLeftDesktop = () => (
    <NavbarGroup align={Alignment.START}>
      {playgroundOnlyNavbarLeftInfo.map((entry, i) => (
        <DesktopNavLink key={i} {...entry} />
      ))}
    </NavbarGroup>
  );

  const renderPlaygroundOnlyNavbarLeftMobile = () => (
    <MobileHamburger navlinks={playgroundOnlyNavbarLeftInfo} />
  );

  const renderFullAcademyNavbarLeftDesktop = () => {
    const entries = assessmentTypesToNavlinkInfo({
      assessmentTypes,
      courseId,
      isEnrolledInACourse,
    });

    const desktopNavbarLeftPopoverContent = (
      <Navbar>
        <NavbarGroup>
          {entries.map((entry, i) => (
            <DesktopNavLink key={i} {...entry} />
          ))}
        </NavbarGroup>
      </Navbar>
    );
    const topNavbarNavlinks = [
      '/playground',
      ...textbookRoutes(languages),
      '/contributors',
      coursePaths(courseId).achievements,
      coursePaths(courseId).leaderboard,
    ];
    const enableDesktopPopover =
      courseId != null && !!topNavbarNavlinks.find(x => location.pathname.startsWith(x));
    const highlightDesktopLogo = (location: Location) => {
      // Highlight main logo when none of the topmost-blue navbar links are active
      return !topNavbarNavlinks.find(x => location.pathname.startsWith(x));
    };

    return (
      <NavbarGroup align={Alignment.START}>
        <Popover
          position={Position.BOTTOM_RIGHT}
          interactionKind="hover"
          content={desktopNavbarLeftPopoverContent}
          popoverClassName={classes['desktop-navbar-popover']}
          disabled={!enableDesktopPopover}
        >
          <NavLink
            className={classes['NavigationBar__link']}
            to={courseId == null ? '/welcome' : coursePaths(courseId).course}
          >
            <NavbarHeading>
              <Button
                className={classes['app-title']}
                variant="minimal"
                icon={IconNames.SYMBOL_DIAMOND}
                active={highlightDesktopLogo(location)}
              >
                {courseShortName || Constants.sourceAcademyDeploymentName}
              </Button>
            </NavbarHeading>
          </NavLink>
        </Popover>
        {fullAcademyNavbarLeftCommonInfo.map((entry, i) => (
          <DesktopNavLink key={i} {...entry} />
        ))}
      </NavbarGroup>
    );
  };

  const renderFullAcademyNavbarLeftMobile = () => (
    <MobileHamburger navlinks={fullAcademyMobileNavbarLeftInfoWithAssessments} />
  );

  const commonNavbarRight = (
    <NavbarGroup align={Alignment.END}>
      <NavigationBarLangSelectButton />
      <NavLink
        className={({ isActive }) =>
          classNames(classes['NavigationBar__link'], Classes.BUTTON, Classes.MINIMAL, {
            [Classes.ACTIVE]: isActive,
          })
        }
        to="/contributors"
      >
        <Icon icon={IconNames.HEART} />
      </NavLink>

      <div className="visible-xs">
        <NavbarDivider className={classes['thin-divider']} />
      </div>
      <div className="hidden-xs">
        <NavbarDivider className="default-divider" />
      </div>

      <Dropdown />
    </NavbarGroup>
  );
  const navbarType = useSecondaryNavbarType();
  const textbook = useCurrentTextbook();
  return (
    <>
      <Navbar
        className={classNames(classes['NavigationBar'], classes['primary-navbar'], Classes.DARK)}
      >
        {Constants.playgroundOnly
          ? isMobileBreakpoint
            ? renderPlaygroundOnlyNavbarLeftMobile()
            : renderPlaygroundOnlyNavbarLeftDesktop()
          : isMobileBreakpoint
            ? renderFullAcademyNavbarLeftMobile()
            : renderFullAcademyNavbarLeftDesktop()}
        {commonNavbarRight}
      </Navbar>

      {textbook ? (
        // Keyed, so that a search of one book does not stay open in another
        <TextbookNavigationBar key={textbook.route} textbook={textbook} />
      ) : navbarType === 'hidden' ? null : !Constants.playgroundOnly &&
        isEnrolledInACourse &&
        !isMobileBreakpoint ? (
        <AcademyNavigationBar assessmentTypes={assessmentTypes} />
      ) : null}
    </>
  );
}

export default NavigationBar;
